// Use the existing OpenAI structured import prompt with image inputs directly.
// Photos are not written to disk or DB; only the parsed structured draft is stored.
export const MAX_PHOTO_BYTES=2_500_000;
export const MAX_PHOTOS=3;
export const MAX_TOTAL_PHOTOS_BYTES=5_500_000;
export type ImportPhoto={name:string;dataUrl:string};
export async function preparePhotos(files:File[]):Promise<ImportPhoto[]>{
 if(!files.length||files.length>MAX_PHOTOS)throw new Error(`Choose 1 to ${MAX_PHOTOS} photos.`);
 const total=files.reduce((sum,f)=>sum+f.size,0);
 if(total>MAX_TOTAL_PHOTOS_BYTES)throw new Error('Photos exceed the 5.5 MB combined limit. Please reduce their size.');
 const output:ImportPhoto[]=[];
 for(const f of files){
  if(f.size<20||f.size>MAX_PHOTO_BYTES)throw new Error(`"${f.name}" must be smaller than 2.5 MB; the browser can compress large photos.`);
  const b=Buffer.from(await f.arrayBuffer());
  const jpeg=b.length>3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
  const png=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const webp=b.subarray(0,4).toString('ascii')==='RIFF'&&b.subarray(8,12).toString('ascii')==='WEBP';
  const mime=jpeg?'image/jpeg':png?'image/png':webp?'image/webp':null;
  if(!mime)throw new Error(`Unsupported or invalid image: "${f.name}". Use JPG, PNG or WebP; convert HEIC first.`);
  output.push({name:f.name.slice(0,100),dataUrl:`data:${mime};base64,${b.toString('base64')}`});
 }
 return output;
}
