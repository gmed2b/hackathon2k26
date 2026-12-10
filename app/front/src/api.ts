import mock from './mock.json'; import type {Reservation,Confirmation} from './types'; import {validate} from './selection';
export const demo= !import.meta.env.VITE_API_URL;
export const sample:Reservation=mock['1_consulter_les_cabines'].reponse;
export class ApiError extends Error {constructor(public status:number,message:string){super(message)}}
const base=import.meta.env.VITE_API_URL||'';
async function request<T>(id:string,method='GET',body?:unknown):Promise<T>{const r=await fetch(`${base}/reservation/${encodeURIComponent(id)}/cabines`,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok)throw new ApiError(r.status,data.erreur?.message||`Erreur ${r.status}`);return data}
export async function getReservation(id:string):Promise<Reservation>{if(!demo)return request(id);if(id!==sample.reservationId)throw new ApiError(404,'Réservation inconnue');return structuredClone(sample)}
export async function confirm(id:string,ids:string[]):Promise<Confirmation>{if(!demo)return request(id,'POST',{cabinesChoisies:ids});const r=await getReservation(id);const err=validate(ids,r.cabinesDisponibles.map(c=>c.numero),r.nbCabinesAChoisir);if(err)throw new ApiError(err==='CABINE_INDISPONIBLE'?409:400,err);return {reservationId:id,statut:'CONFIRMEE',cabinesChoisies:r.cabinesDisponibles.filter(c=>ids.includes(c.numero))}}
