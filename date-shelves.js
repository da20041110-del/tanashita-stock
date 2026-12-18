// 伊達店の内寸（幅、高さ、奥行き cm）。仕切りや隙間を引く前の名目容量。
export const shelves = new Map();
for (const [ranges,w,h,d] of [
  [[[1,6],[34,39]],75,35,35],
  [[[7,33]],80,35,35],
  [[[40,47],[56,71]],65,30,38],
  [[[48,55],[72,79]],78,25,35]
]) {
  for (const [start,end] of ranges) for(let n=start;n<=end;n++){
    const id=String(n).padStart(2,"0");
    if(shelves.has(id)) throw Error("Duplicate shelf");
    shelves.set(id,{w,h,d,liters:w*h*d/1000});
  }
}
