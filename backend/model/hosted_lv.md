# LVNet-112

The free CPU deployment uses a binary U-Net trained on the local EchoNet-Dynamic LV tracings. Each sampled grayscale frame is scaled to [0,1] and passed through the ONNX model at 112 × 112. The local PyTorch configuration continues to use the CAMUS checkpoint.

Training used 14,920 annotated frames from 7,460 TRAIN videos. The selected checkpoint was epoch 10 of 11 completed epochs on a 14-epoch cosine schedule, with a mean raw validation Dice of 0.92748 on 2,576 VAL frames. The exported polygons rasterized by the public inference code had mean Dice 0.92031 on 2,552 traced TEST frames from 1,276 videos. No test contour was missing. This assesses agreement on annotated phases only. It does not establish accuracy on intervening frames, other views, other populations, or new devices.

The model estimates the LV cavity for display only. It does not generate the R3D-18 prediction or quantify ventricular volumes. All 32 inputs use the same frame indices as the Grad-CAM sequence. Missing contours yield transparent attention images. A valid mask may also have zero positive activation. Full-grid activity scores remain unchanged.

For research reproduction, use the backend dependencies with a CUDA-enabled PyTorch build and onnx 1.17.0. Run the following from the backend directory with the locally authorized dataset in videos/EchoNet-Dynamic under the repository root. Training replaces the ONNX model. Keep scratch arrays local and remove them after evaluation.

    python train_hosted_lv.py
    python -c "import train_hosted_lv as t; t.prepare(('TEST',)); t.evaluate()"

The published ONNX SHA-256 is 229a6b206f9d192838c1b3fbb863126c15bb73d2f23ecb5355749f19592e4aa6.
