const fs = require('fs');
const file = 'src/pages/ExaminationPage.tsx';
let content = fs.readFileSync(file, 'utf8');

// Find the section to replace
const startMarker = '{[\n                    {\n                      key: "academic_performance",';
const endMarker = 'placeholder="Auto-filled remark appears here — edit freely"\n                    />\n                  </div>\n\n                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">';

const startIdx = content.indexOf(startMarker);
const endIdx = content.indexOf(endMarker);

if (startIdx === -1 || endIdx === -1) {
  console.log('Markers not found');
  console.log('startIdx:', startIdx);
  console.log('endIdx:', endIdx);
  process.exit(1);
}

const replacement = `                  <div>
                    <label className="text-[9px] font-bold text-rose-500 uppercase tracking-wider mb-0.5 block">
                      Remarks
                    </label>
                    <textarea
                      value={form.final_remark || ""}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, final_remark: e.target.value }))
                      }
                      rows={10}
                      className="w-full px-3 py-2 border-2 border-rose-200 rounded-xl text-base focus:ring-2 focus:ring-rose-200 focus:border-rose-400 resize-y bg-rose-50/40 font-medium leading-relaxed"
                      placeholder="Enter remarks for this student..."
                    />
                  </div>`;

const newContent = content.slice(0, startIdx) + replacement + content.slice(endIdx);
fs.writeFileSync(file, newContent);
console.log('Done!');