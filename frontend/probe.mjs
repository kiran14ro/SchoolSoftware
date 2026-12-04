import { chartMetrics } from './cm.mjs';
const DEPTS = ['Administration','Academic','Accounts','Support','Library','Transport','Examination','Sports'];
const ATT = ['Present','Absent','Late','On Leave','Holiday'];
for (const w of [383, 383]) {
  for (const [n, L] of [['dept8', DEPTS], ['att5', ATT]]) {
    const m = chartMetrics(w, L);
    console.log(n, 'w='+w, 'int='+m.tickInterval, 'box='+m.categoryTickWidth, 'lines='+m.categoryTickLines, 'pad='+m.categoryTickPad, 'h='+m.categoryTickHeight);
  }
}
