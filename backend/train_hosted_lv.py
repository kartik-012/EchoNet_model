"""Train the hosted 112px LV model from local EchoNet-Dynamic training tracings."""
from pathlib import Path
import csv
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
import numpy as np
import cv2
import torch
from torch import nn
from torch.nn import functional as F

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'videos/EchoNet-Dynamic'
WORK = ROOT / 'scratch'
WORK.mkdir(exist_ok=True)


def prepare(splits=("VAL", "TRAIN")):
    lines = defaultdict(lambda: defaultdict(list))
    with (DATA/'VolumeTracings.csv').open() as f:
        reader = csv.reader(f)
        next(reader)
        for name,x,y,u,v,k in reader:
            lines[name][int(k)].append((float(x), float(y), float(u), float(v)))

    def load(name):
        cap = cv2.VideoCapture(str(DATA/'Videos'/name))
        result = []
        try:
            for k, chords in sorted(lines[name].items()):
                cap.set(cv2.CAP_PROP_POS_FRAMES, k)
                ok, frame = cap.read()
                if not ok:
                    raise ValueError('Unreadable training frame')
                # The first line is the long axis, not a boundary chord.
                a = np.array(chords[1:])
                vertices = np.vstack([a[:, :2], a[::-1, 2:]])
                mask = np.zeros((112,112),np.uint8)
                cv2.fillPoly(mask, [np.rint(vertices*16).astype(np.int32)], 255, shift=4)
                result.append(np.stack([cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY),mask]))
        finally:
            cap.release()
        return result

    with (DATA/'FileList.csv').open() as f:
        rows = list(csv.DictReader(f))
    for split in splits:
        files = [r['FileName']+'.avi' for r in rows if r['Split'].upper()==split and r['FileName']+'.avi' in lines]
        with ThreadPoolExecutor(6) as pool:
            pairs = [pair for group in pool.map(load, files) for pair in group]
        print(split,len(files),len(pairs),flush=True)
        np.save(WORK/(split+'.npy'),np.stack(pairs))
        del pairs


def block(c,n):
    return nn.Sequential(nn.Conv2d(c,n,3,padding=1,bias=False),nn.BatchNorm2d(n),nn.ReLU(),
                         nn.Conv2d(n,n,3,padding=1,bias=False),nn.BatchNorm2d(n),nn.ReLU())


class LVNet(nn.Module):
    def __init__(self):
        super().__init__()
        widths = [16,32,64,96,128]
        self.encoder = nn.ModuleList(block(c,n) for c,n in zip([1]+widths,widths))
        self.decoder = nn.ModuleList(block(c+n,n) for c,n in zip(widths[:0:-1],widths[-2::-1]))
        self.head = nn.Conv2d(widths[0],1,1)

    def forward(self,x):
        skips = []
        for j,layer in enumerate(self.encoder):
            x = layer(F.max_pool2d(x,2) if j else x)
            skips.append(x)
        for skip,layer in zip(skips[-2::-1],self.decoder):
            x = layer(torch.cat([F.interpolate(x,scale_factor=2,mode='nearest'),skip],1))
        return self.head(x)


def train():
    torch.manual_seed(27)
    torch.set_num_threads(2)
    net = LVNet().to('cuda',memory_format=torch.channels_last)
    trainset,val = [torch.from_numpy(np.load(WORK/(s+'.npy'))).cuda() for s in ('TRAIN','VAL')]
    opt = torch.optim.AdamW(net.parameters(),lr=.002,fused=True)
    scaler = torch.amp.GradScaler('cuda')
    epochs = 14
    schedule = torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.00015)
    best = 0
    for epoch in range(epochs):
        net.train()
        for idx in torch.randperm(len(trainset),device='cuda').split(64):
            batch = trainset[idx].float()/255
            r = torch.rand((len(idx),7),device='cuda')*2-1
            angle = r[:,0]*.18
            scale = 1 + r[:,1]*.13
            c,s = angle.cos()*scale,angle.sin()*scale
            theta = torch.stack([c,s,r[:,2]*.12,-s,c*(1+r[:,3]*.08),r[:,4]*.12],1).view(-1,2,3)
            grid = F.affine_grid(theta,batch.shape,align_corners=False)
            im,mask = F.grid_sample(batch,grid,align_corners=False).chunk(2,1)
            im = im.pow(1+r[:,5,None,None,None]*.25)*(1+r[:,6,None,None,None]*.2)
            im = (im + torch.randn_like(im)*.018).clamp(0,1)
            opt.zero_grad(set_to_none=True)
            with torch.autocast('cuda'):
                logits = net(im.contiguous(memory_format=torch.channels_last))
                prob = logits.float().sigmoid()
                dice = (2*(mask*prob).sum((2,3))+1)/((mask+prob).sum((2,3))+1)
                loss = 1-dice.mean()+F.binary_cross_entropy_with_logits(logits,mask)
            scaler.scale(loss).backward()
            scaler.step(opt)
            scaler.update()
        schedule.step()
        net.eval()
        scores = []
        with torch.no_grad(),torch.autocast('cuda'):
            for batch in val.split(64):
                im,mask = (batch.float()/255).chunk(2,1)
                pred = (net(im)>0).float()
                scores.append(2*(mask*pred).sum((2,3))/(mask+pred).sum((2,3)))
        score = torch.cat(scores).mean().item()
        print(epoch+1,score,flush=True)
        if score>best:
            torch.save(net.state_dict(),WORK/'lvnet.pt')
            best = score


def export():
    # Requires onnx 1.17 for the one-time export. Render only needs OpenCV.
    net = LVNet().eval()
    net.load_state_dict(torch.load(WORK/'lvnet.pt',map_location='cpu',weights_only=True))
    torch.onnx.export(net,torch.zeros(1,1,112,112),str(ROOT/'backend/model/hosted_lv.onnx'),
                      opset_version=13,dynamo=False,input_names=['gray'],output_names=['logits'])


def evaluate():
    """Evaluate final rasterized polygons, counting missing masks as zero Dice."""
    from hosted_lv import segment, region
    cv2.setNumThreads(1)
    frames = np.load(WORK/'TEST.npy', mmap_mode='r')
    dice = []
    missing = 0
    for gray, target in frames:
        points, = segment([cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)])
        missing += int(points is None)
        predicted = region(points)
        truth = target > 0
        dice.append(2*(predicted & truth).sum()/max(1, predicted.sum()+truth.sum()))
    print(f"Test frames {len(dice)}, missing {missing}, mean Dice {np.mean(dice):.5f}")


if __name__=='__main__':
    prepare()
    train()
    export()
