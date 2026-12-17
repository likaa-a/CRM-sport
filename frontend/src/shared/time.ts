let activeZone='Europe/Moscow';
export const configureTimezone=(zone:string)=>{activeZone=zone};
export const organizationTimezone=()=>activeZone;
export function zonedLocal(value:string|Date,zone=activeZone){const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));const get=(type:string)=>parts.find(p=>p.type===type)?.value;return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;}
export function zonedToUtc(local:string,zone=activeZone){const target=Date.parse(local+'Z');if(!Number.isFinite(target))throw new Error('Проверьте дату и время');let guess=target;for(let i=0;i<3;i++){const wall=Date.parse(zonedLocal(new Date(guess),zone)+'Z');guess+=target-wall}if(zonedLocal(new Date(guess),zone)!==local.slice(0,16))throw new Error('Это время не существует в часовом поясе школы');return new Date(guess).toISOString();}
export const organizationTime=(value:string)=>new Intl.DateTimeFormat('ru-RU',{timeZone:activeZone,hour:'2-digit',minute:'2-digit'}).format(new Date(value));
