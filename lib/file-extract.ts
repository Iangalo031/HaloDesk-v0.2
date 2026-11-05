import {validateOfficeArchive} from './archive-safety';
// Extract TEXT ONLY. Files are not persisted; malformed/unreadable uploads are rejected.
export const importFormats=['.txt','.csv','.json','.xlsx','.docx','.pdf'];
export const MAX_IMPORT_FILE_BYTES=2_000_000;
const MAX_TEXT_CHARS=42000;
export async function extractUpload(file:File):Promise<{text:string;truncated:boolean}>{
 const name=file.name.toLowerCase(),ext=name.slice(name.lastIndexOf('.'));
 if(!importFormats.includes(ext))throw new Error('Supported formats: CSV, XLSX, DOCX, PDF, TXT, JSON.');
 if(file.size<10||file.size>MAX_IMPORT_FILE_BYTES)throw new Error('File must be between 10 bytes and 2 MB.');
 const bytes=Buffer.from(await file.arrayBuffer());
 if(ext==='.xlsx'||ext==='.docx')await validateOfficeArchive(bytes);
 let text='';
 if(['.txt','.csv','.json'].includes(ext)){
  text=bytes.toString('utf8').replace(/^\uFEFF/,'');
 }else if(ext==='.docx'){
  if(bytes[0]!==0x50||bytes[1]!==0x4b)throw new Error('Invalid DOCX file.');
  const mammoth=await import('mammoth');const result=await mammoth.extractRawText({buffer:bytes});text=result.value;
 }else if(ext==='.xlsx'){
  if(bytes[0]!==0x50||bytes[1]!==0x4b)throw new Error('Invalid XLSX file.');
  const ExcelJS=(await import('exceljs')).default;
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(bytes as any);
  const chunks:string[]=[];let collected=0;
  for(const sheet of workbook.worksheets.slice(0,10)){
   chunks.push(`\n### Sheet: ${sheet.name}\n`);
   sheet.eachRow({includeEmpty:false},(row:any,rowNumber:number)=>{
    if(rowNumber>250||collected>MAX_TEXT_CHARS+3000)return;
    const cells:Array<string>=[];
    row.eachCell({includeEmpty:true},(cell:any)=>{if(cells.length<24)cells.push(String(cell.text||'').replace(/[\t\n\r]+/g,' ').slice(0,250));});
    const line=cells.join(' | ')+'\n';chunks.push(line);collected+=line.length;
   });
  }
  text=chunks.join('');
 }else if(ext==='.pdf'){
  if(bytes.subarray(0,5).toString()!=='%PDF-')throw new Error('Invalid PDF file.');
  const {PDFParse}=await import('pdf-parse');const parser=new PDFParse({data:new Uint8Array(bytes)});
  try{const result=await parser.getText({first:15});text=result.text;}finally{await parser.destroy();}
 }
 const cleaned=text.replace(/\x00/g,'').trim();
 if(cleaned.length<15)throw new Error('No readable text found. Scanned/image-only PDFs need OCR before import; please upload an XLSX/CSV or selectable-text PDF.');
 return {text:cleaned.slice(0,MAX_TEXT_CHARS),truncated:cleaned.length>MAX_TEXT_CHARS};
}
