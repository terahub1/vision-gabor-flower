import { describe, expect, it } from "vitest";
import { angle, normalize } from "../../src/flower-vision/FlowerVisionGeometry";
import { gaborFrame, inverseRotatePoint } from "../../src/flower-gabor/FlowerGaborPatch";
import { rotatePoint } from "../../src/flower-vision/FlowerVisionRenderer";
import { CAMERA_DISTANCE, SPHERE_RADIUS_RATIO } from "../../src/flower-vision/FlowerVisionConstants";
import { hitTest } from "../../src/flower-gabor-search/FlowerGaborSearchHitTest";
import { CANDIDATE_COUNT, CANDIDATE_DIRECTIONS, CANDIDATE_SIGMA_DEG, MAX_SEARCH2_SPEED_MULTIPLIER, NEXT_TRIAL_NOTICE, NOTICE_S, ORIENTATIONS_DEG, PAD_GAP_CSS_PX, PAD_GAP_NARROW_CSS_PX, PAD_MARGIN_CSS_PX, PAD_NARROW_BELOW_CSS_PX, SEARCH2_SPEED_OPTIONS, SETTING_GROUP_LABELS } from "../../src/flower-gabor-search2/FlowerGaborSearch2Constants";
import { applyDrag, composePose, focusRotation, multiplyQuaternions, noManualRotation, normalizeQuaternion, poseToMatrix, matrixToPose, quaternionBetween, resetStep, slerp } from "../../src/flower-gabor-search2/FlowerGaborSearch2Manual";
import { candidateCenters, meetsMinimumTapAt2, search2TapTargets, splitStage2, startPose } from "../../src/flower-gabor-search2/FlowerGaborSearch2Grid";
import { answerSearch2, createSearch2Session, nextSearch2Trial } from "../../src/flower-gabor-search2/FlowerGaborSearch2Trials";
import { lineKeep } from "../../src/flower-gabor/FlowerGaborLineMask";
import { GABOR_APPEAR_DELAY_S, GABOR_FADE_IN_S, MESSAGE_AREA_HEIGHT_CSS_PX } from "../../src/flower-gabor-search2/FlowerGaborSearch2Constants";
const random=()=>.25; const resolved={latitudeDeg:20,speedMultiplier:1,frequency:3,belowMinimumTap:false};
describe("FLOWER × GABOR さがし２",()=>{
 it("round-trips poses and composes identity",()=>{const p={yaw:.3,pitch:.2,roll:-.4,scale:1};const q=matrixToPose(poseToMatrix(p),p.scale);expect(q.yaw).toBeCloseTo(p.yaw);expect(q.pitch).toBeCloseTo(p.pitch);expect(q.roll).toBeCloseTo(p.roll);const identity=composePose(p,noManualRotation());expect(identity.yaw).toBeCloseTo(p.yaw);expect(identity.pitch).toBeCloseTo(p.pitch);expect(identity.roll).toBeCloseTo(p.roll);expect(identity.scale).toBe(p.scale);});
 it("moves the sphere in drag directions and resets",()=>{const p=startPose(20),right=composePose(p,applyDrag(noManualRotation(),10,0)),down=composePose(p,applyDrag(noManualRotation(),0,10));const center=[0,0,1] as [number,number,number];expect(rotatePoint(center,right)[0]).toBeGreaterThan(rotatePoint(center,p)[0]);expect(rotatePoint(center,down)[1]).toBeLessThan(rotatePoint(center,p)[1]);const q=applyDrag(noManualRotation(),30,10);expect(resetStep(q,.6)[0]).toBeCloseTo(1);});
 it("rotates a vector onto the target and slerps toward it",()=>{const identity={yaw:0,pitch:0,roll:0,scale:1};const a=quaternionBetween([0,0,1],[1,0,0]);const rotated=rotatePoint([0,0,1],composePose(identity,a));expect(rotated[0]).toBeCloseTo(1,5);expect(rotated[1]).toBeCloseTo(0,5);expect(rotated[2]).toBeCloseTo(0,5);const opposite=quaternionBetween([0,0,1],[0,0,-1]);expect(Math.abs(opposite[0])).toBeLessThan(1e-6);const start=noManualRotation(),end=multiplyQuaternions(quaternionBetween([0,0,1],[0,1,0]),start);expect(slerp(start,end,0)).toEqual(normalizeQuaternion(start));const mid=slerp(start,end,.5),full=slerp(start,end,1);expect(full[0]).toBeCloseTo(end[0],5);expect(mid[0]).toBeGreaterThan(Math.min(start[0],end[0])-1e-6);});
 it("turns the correct candidate to screen centre over the focus window",()=>{const latitude=20,pose=startPose(latitude),centers=candidateCenters(latitude),correct=centers[3];const q0=applyDrag(noManualRotation(),5,-3);const q1=focusRotation(pose,q0,correct,1);const facing=composePose(pose,q1);const w=normalize(rotatePoint(correct,facing));expect(w[0]).toBeCloseTo(0,4);expect(w[1]).toBeCloseTo(0,4);expect(w[2]).toBeCloseTo(1,4);const partial=focusRotation(pose,q0,correct,0);expect(partial).toEqual(normalizeQuaternion(q0));});
 it("places thirty well-spaced candidates with the centre most visible",()=>{expect(CANDIDATE_DIRECTIONS).toHaveLength(30);expect(CANDIDATE_COUNT).toBe(30);const normalized=CANDIDATE_DIRECTIONS.map((d)=>normalize(d as [number,number,number]));for(let i=0;i<normalized.length;i++)for(let j=i+1;j<normalized.length;j++)expect(angle(normalized[i],normalized[j])*180/Math.PI).toBeGreaterThanOrEqual(36-1e-6);for(const latitude of [0,20,40]){const centers=candidateCenters(latitude);expect(centers).toHaveLength(30);const pose=startPose(latitude);expect(rotatePoint(centers[0],pose)[2]).toBeGreaterThanOrEqual(.9-1e-6);const visible=centers.filter((c)=>rotatePoint(c,pose)[2]>0).length;expect(visible).toBeGreaterThanOrEqual(8);}});
 it("uses unique patterns with the correct stripe count only once, across ten non-repeating trials",()=>{const session=createSearch2Session(random);expect(session.targetPositions).toHaveLength(10);expect(new Set(session.targetPositions).size).toBe(10);const trial=nextSearch2Trial(session,resolved,random);expect(trial.candidates).toHaveLength(30);expect(new Set(trial.candidates.map(x=>`${x.pattern.id}/${x.screenOrientationDeg}`)).size).toBe(30);const correct=trial.candidates[trial.correctSlot].pattern.id;expect(trial.candidates.filter(x=>x.pattern.id===correct)).toHaveLength(1);expect(CANDIDATE_SIGMA_DEG).toBe(6);expect(ORIENTATIONS_DEG).toHaveLength(12);});
 it("keeps the finest stripes under three per second at the fastest speed",()=>{const finestWavelengthRad=0.9*CANDIDATE_SIGMA_DEG*Math.PI/180;const stripesPerSecond=MAX_SEARCH2_SPEED_MULTIPLIER*Math.hypot(.105,.031)/finestWavelengthRad;expect(stripesPerSecond).toBeLessThan(3);expect(SEARCH2_SPEED_OPTIONS.map(x=>x.multiplier)).toEqual([1,1.8,2.5]);});
 it("places the pad beside the sphere without overlapping it, with a wider gap than before",()=>{for(const [w,h] of [[375,636],[1280,720],[768,900]] as const){const s=splitStage2(w,h);const cx=s.sphereDrawRect.x+s.sphereDrawRect.width/2,cy=s.sphereDrawRect.y+s.sphereDrawRect.height/2;const px=s.padRect.x+s.padRect.width/2,py=s.padRect.y+s.padRect.height/2;const distance=Math.hypot(px-cx,py-cy);expect(distance).toBeGreaterThan(s.sphereRadiusCssPx+s.padRect.width/2-1e-6);expect(s.padRect.x).toBeGreaterThanOrEqual(s.sphereRect.x-1e-6);expect(s.padRect.x+s.padRect.width).toBeLessThanOrEqual(s.sphereRect.x+s.sphereRect.width+1e-6);expect(s.padRect.y).toBeGreaterThanOrEqual(s.sphereRect.y-1e-6);expect(s.padRect.y+s.padRect.height).toBeLessThanOrEqual(s.sphereRect.y+s.sphereRect.height+1e-6);}const portrait=splitStage2(375,636);expect(portrait.padRect.width).toBeCloseTo(88);expect(portrait.sphereRadiusCssPx).toBeCloseTo(115.5,1);expect(portrait.padRect.x-(portrait.sphereDrawRect.x+portrait.sphereDrawRect.width/2+portrait.sphereRadiusCssPx)).toBeCloseTo(PAD_GAP_NARROW_CSS_PX,5);const landscape=splitStage2(1280,720);expect(landscape.padRect.width).toBeCloseTo(112);const landscapeCx=landscape.sphereDrawRect.x+landscape.sphereDrawRect.width/2;expect(landscape.padRect.x-(landscapeCx+landscape.sphereRadiusCssPx)).toBeGreaterThanOrEqual(PAD_GAP_CSS_PX-1e-6);});
 it("keeps inverse rotation stable after manual composition",()=>{const p=composePose(startPose(20),applyDrag(noManualRotation(),19,-8));const q=[.2,.1,.9] as [number,number,number];const back=inverseRotatePoint(rotatePoint(q,p),p);expect(back[0]).toBeCloseTo(q[0],9);expect(back[1]).toBeCloseTo(q[1],9);expect(back[2]).toBeCloseTo(q[2],9);});
 it("hits the dragged candidate at the sphereDrawRect-based position and meets the minimum tap size at the new (narrower) pad radius",()=>{const latitude=20,pose=composePose(startPose(latitude),applyDrag(noManualRotation(),19,-8)),centers=candidateCenters(latitude),frames=centers.map(gaborFrame),radius=115.5,targets=search2TapTargets(centers,frames,pose,radius),side=radius/SPHERE_RADIUS_RATIO,cx=side/2,sphereRect={x:0,y:0,width:side,height:side},record={canvasWidth:sphereRect.width,canvasHeight:sphereRect.height,sphereRect,pose,candidates:centers.map((center,i)=>({center,tapRadiusRad:targets[i].tapRadiusRad,selectable:targets[i].selectable}))};let checked=0;for(let i=0;i<centers.length;i+=1){if(!targets[i].selectable)continue;const r=rotatePoint(centers[i],pose),f=CAMERA_DISTANCE/(CAMERA_DISTANCE-r[2]),x=cx+r[0]*radius*f,y=cx-r[1]*radius*f;expect(hitTest(x,y,record)).toBe(i);checked+=1;}expect(checked).toBeGreaterThan(0);expect(meetsMinimumTapAt2(latitude,radius)).toBe(true);});
 it("labels the three setting groups and defines the next-trial notice",()=>{expect(SETTING_GROUP_LABELS).toEqual({latitude:"ばしょ",speed:"はやさ",frequency:"せんの こまかさ"});expect(NEXT_TRIAL_NOTICE).toBe("つぎの もんだいから かわるよ");expect(NOTICE_S).toBeGreaterThan(0);});
 it("counts correct answers in the session and resets them on a fresh session",()=>{const session=createSearch2Session(random);expect(session.correctCount).toBe(0);const afterCorrect=answerSearch2(session,true);expect(afterCorrect.correctCount).toBe(1);const afterWrong=answerSearch2(afterCorrect,false);expect(afterWrong.correctCount).toBe(1);const afterOmitted=answerSearch2(afterWrong);expect(afterOmitted.correctCount).toBe(1);expect(afterOmitted.trialNumber).toBe(3);});
 it("fades the line mask by strength while leaving the default (omitted) behaviour unchanged",()=>{const mask={patches:[{center:[0,0,1] as [number,number,number],sigmaRad:CANDIDATE_SIGMA_DEG*Math.PI/180}]};const center:[number,number,number]=[0,0,1];const full=lineKeep(center,1,mask);expect(lineKeep(center,1,{...mask,strength:1})).toBeCloseTo(full);expect(lineKeep(center,1,{...mask,strength:0})).toBeCloseTo(1);expect(lineKeep(center,1,{...mask,strength:0.5})).toBeCloseTo((1+full)/2);});
 it("defines the intro delay and fade-in durations used before the pattern appears",()=>{expect(GABOR_APPEAR_DELAY_S).toBe(3);expect(GABOR_FADE_IN_S).toBe(0.8);expect(MESSAGE_AREA_HEIGHT_CSS_PX).toBe(40);});
 it("centres the sphere horizontally within the room left by the sample band and the pad's (unchanged) gap",()=>{
  for(const [w,h] of [[1531,740],[1920,1000],[500,1000],[375,636]] as const){
   const s=splitStage2(w,h);
   const narrow=s.sphereRect.width<PAD_NARROW_BELOW_CSS_PX;
   const gap=narrow?PAD_GAP_NARROW_CSS_PX:PAD_GAP_CSS_PX;
   const lower=s.sphereRect.x+PAD_MARGIN_CSS_PX+s.sphereRadiusCssPx;
   const upper=s.padRect.x-gap-s.sphereRadiusCssPx;
   const centerX=s.sphereDrawRect.x+s.sphereDrawRect.width/2;
   const expected=Math.min(Math.max(w/2,lower),upper);
   expect(centerX).toBeCloseTo(expected,5);
   expect(centerX).toBeGreaterThanOrEqual(lower-1e-6);
   expect(centerX).toBeLessThanOrEqual(upper+1e-6);
  }
 });
 it("centres the sphere at the screen's horizontal middle on a wide landscape screen, while keeping the pad where it already was",()=>{
  const s=splitStage2(1531,740);
  const centerX=s.sphereDrawRect.x+s.sphereDrawRect.width/2;
  expect(centerX).toBeCloseTo(1531/2,1);
  expect(s.padRect.x).toBeGreaterThan(centerX);
 });
 it("keeps the portrait (narrow) layout's sphere position, pad position and radius unchanged",()=>{
  const s=splitStage2(375,636);
  expect(s.sphereRadiusCssPx).toBeCloseTo(115.5,1);
  const centerX=s.sphereDrawRect.x+s.sphereDrawRect.width/2;
  expect(s.padRect.x-centerX-s.sphereRadiusCssPx).toBeCloseTo(PAD_GAP_NARROW_CSS_PX,5);
 });
 it("still hits the correct candidate once the sphere has moved toward the middle of a wide screen",()=>{
  const w=1531,h=740,latitude=20;
  const s=splitStage2(w,h);
  const pose=composePose(startPose(latitude),applyDrag(noManualRotation(),19,-8));
  const centers=candidateCenters(latitude),frames=centers.map(gaborFrame);
  const targets=search2TapTargets(centers,frames,pose,s.sphereRadiusCssPx);
  const record={canvasWidth:w,canvasHeight:h,sphereRect:{x:Math.round(s.sphereDrawRect.x),y:Math.round(s.sphereDrawRect.y),width:Math.round(s.sphereDrawRect.width),height:Math.round(s.sphereDrawRect.height)},pose,candidates:centers.map((center,i)=>({center,tapRadiusRad:targets[i].tapRadiusRad,selectable:targets[i].selectable}))};
  const cx=s.sphereDrawRect.x+s.sphereDrawRect.width/2,cy=s.sphereDrawRect.y+s.sphereDrawRect.height/2;
  let checked=0;
  for(let i=0;i<centers.length;i+=1){
   if(!targets[i].selectable)continue;
   const r=rotatePoint(centers[i],pose),f=CAMERA_DISTANCE/(CAMERA_DISTANCE-r[2]);
   const x=cx+r[0]*s.sphereRadiusCssPx*f,y=cy-r[1]*s.sphereRadiusCssPx*f;
   expect(hitTest(x,y,record)).toBe(i);
   checked+=1;
  }
  expect(checked).toBeGreaterThan(0);
 });
});
