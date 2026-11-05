import yauzl from 'yauzl';
// Inspect the ZIP directory before DOCX/XLSX libraries inflate it.
export async function validateOfficeArchive(bytes:Buffer){
 await new Promise<void>((resolve,reject)=>{
  yauzl.fromBuffer(bytes,{lazyEntries:true,autoClose:true},(error,zip)=>{
   if(error||!zip){reject(new Error('Invalid Office file.'));return;}
   let total=0,count=0,done=false;
   const fail=()=>{if(done)return;done=true;zip.close();reject(new Error('Office file exceeds safe extraction limits.'));};
   zip.on('error',()=>{if(!done){done=true;reject(new Error('Invalid Office file.'));}});
   zip.on('entry',entry=>{
    total+=entry.uncompressedSize;count++;
    if(count>2000||total>20_000_000||entry.uncompressedSize>10_000_000||
     entry.uncompressedSize>Math.max(1,entry.compressedSize)*200||(entry.generalPurposeBitFlag&1)){fail();return;}
    zip.readEntry();
   });
   zip.on('end',()=>{if(!done){done=true;resolve();}});zip.readEntry();
  });
 });
}
