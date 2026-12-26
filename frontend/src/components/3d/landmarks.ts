export const landmarks = [
  { name:"Apex", at:[.24,-.87,.12], note:"Compare the tip of the ventricle across frames to follow shortening." },
  { name:"LV cavity", at:[.31,-.39,.26], note:"The model estimates ejection fraction from a sequence of four-chamber images." },
  { name:"Mitral annulus", at:[.12,.045,.18], note:"Watch the base move toward the apex during contraction." },
  { name:"LAD artery", at:[-.08,-.18,.48], note:"An anterior surface landmark. The model does not evaluate coronary narrowing." }
] as const;

export interface Inspection {
  leaders?:React.RefObject<SVGSVGElement | null>;
  angle?:number;
  mode:"Wire"|"Tissue"|"Neural"|"Crystal"|"Flow";
  cut:number; ef:number; bpm:number; color:string; pins:boolean;
  focus:number; inspect:(id:number)=>void; home:number;
  beat:()=>number; pulse:React.MutableRefObject<number>;
}

