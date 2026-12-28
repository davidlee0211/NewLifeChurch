// 그림 문자열(art.js)을 화면에 넣는 부품. 그림에는 사용자 입력이 들어가지 않습니다.
import { memo } from "react";
import { aura, boss, comp, crop, hero, scene } from "@/game/art";
import type { Equip } from "@/game/rules";

export const Art = memo(function Art({ html }: { html: string }) { return <span className="cx" dangerouslySetInnerHTML={{ __html: html }} />; });
export const Hero = ({ e, cls = "" }: { e: Equip; cls?: string }) => <Art html={hero(e, cls)} />;
export const Hz = ({ e, cls = "", a = 0, crowd = false, id }: { e: Equip; cls?: string; a?: number; crowd?: boolean; id?: string }) => (
  <div className="hz" id={id}><Art html={aura(a, crowd)} /><Hero e={e} cls={cls} /></div>
);
export const Boss = ({ i, m = "" }: { i: number; m?: string }) => <Art html={boss(i, m)} />;
export const Scene = ({ t = 0 }: { t?: number }) => <Art html={scene(t)} />;
export const Comp = ({ l }: { l: number }) => <Art html={comp(l)} />;
export const Crop = ({ e, v }: { e: Equip; v: string }) => <Art html={crop(e, v)} />;
