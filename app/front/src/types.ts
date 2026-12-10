export interface Cabin {numero:string; pont:number; type:string; capacite:number; accessiblePMR:boolean; animauxAcceptes:boolean; serrureConnectee:boolean}
export interface Reservation {reservationId:string;navire:string;passagers:{adultes:number;enfants:number;animaux:number;mobiliteReduite:boolean};nbCabinesAChoisir:number;cabinesDisponibles:Cabin[];cabinesChoisies:string[]}
export interface Confirmation {reservationId:string;statut:string;cabinesChoisies:Cabin[]}
