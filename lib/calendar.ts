export function monthCalendar(year:number,month:number){
 const first=new Date(Date.UTC(year,month,1)),days=new Date(Date.UTC(year,month+1,0)).getUTCDate();
 return Array.from({length:Math.ceil((first.getUTCDay()+days)/7)*7},(_,i)=>{
  const date=new Date(Date.UTC(year,month,1-first.getUTCDay()+i));
  return {date:date.toISOString().slice(0,10),same:date.getUTCMonth()===month,day:date.getUTCDate()};
 });
}
