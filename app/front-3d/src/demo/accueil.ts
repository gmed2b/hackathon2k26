// Page de démonstration du composant Accueil3D (accueil.html). Hors du build embarqué.
import glbNavire from '../../../data/navire/mega-serena-accueil.glb?url'
import { Accueil3D, type LieuAccueil } from '../carte/accueil3d'
import { LIEUX_MSE } from '../plan/navire-mse'

const style = document.createElement('style')
style.textContent = `
html, body { margin: 0; height: 100%; background: #e9ecf5; font-family: Montserrat, system-ui, sans-serif; color: #252B6A; }
.demo { display: flex; gap: 28px; align-items: center; justify-content: center; min-height: 100%; padding: 20px; box-sizing: border-box; flex-wrap: wrap; }
.telephone { width: 390px; height: 800px; border-radius: 44px; padding: 10px; background: #1c2050; box-shadow: 0 20px 60px rgba(37,43,106,.35); box-sizing: border-box; }
.telephone .ecran { width: 100%; height: 100%; border-radius: 34px; overflow: hidden; position: relative; }
.telephone.large { width: min(1100px, 92vw); height: min(720px, 86vh); border-radius: 18px; }
.telephone.large .ecran { border-radius: 10px; }
.panneau { width: 320px; display: flex; flex-direction: column; gap: 14px; }
.panneau h1 { font-size: 20px; margin: 0; }
.note { font-size: 12.5px; line-height: 1.45; color: #4a4f80; margin: 0; }
.groupe { display: flex; flex-direction: column; gap: 6px; }
.etiquette { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: #6b6f8f; }
button { font: inherit; font-size: 13.5px; font-weight: 700; border: 0; border-radius: 12px; padding: 10px 12px; text-align: left;
  background: #fff; color: #252B6A; cursor: pointer; box-shadow: 0 2px 8px rgba(37,43,106,.12); }
button[aria-pressed="true"] { background: #252B6A; color: #FFED00; }
.ponts { display: flex; flex-wrap: wrap; gap: 6px; }
.ponts button { padding: 8px 10px; min-width: 42px; text-align: center; }
output { font-size: 13px; background: #fff; border-radius: 10px; padding: 10px; min-height: 20px; }
label { font-size: 13px; }
/* ?plein : la vue occupe toute la fenêtre (test en émulation mobile), sans panneau */
body.plein .demo { padding: 0; display: block; }
body.plein .telephone { width: 100vw; height: 100vh; border-radius: 0; padding: 0; box-shadow: none; }
body.plein .telephone .ecran { border-radius: 0; }
body.plein .panneau { display: none; }
`
document.head.append(style)
if (new URLSearchParams(location.search).has('plein')) document.body.classList.add('plein')

const ecran = document.getElementById('ecran')!
const parametres = new URLSearchParams(location.search)
// ?instantane : sans animation ni rotation (captures d'écran reproductibles)
const instantane = parametres.has('instantane')
const accueil = new Accueil3D(ecran, glbNavire, instantane ? { animations: false, rotationAuto: false } : {})
;(window as unknown as { accueil: Accueil3D }).accueil = accueil

// Garages : épingle de la couleur de la zone (couleurs du modèle 3D, relevées sur l'app officielle)
const COULEURS_GARAGE: Record<string, string> = { poisson: '#2E9E5B', etoile: '#E0452B', hippocampe: '#1C7CC4' }
const lieux: LieuAccueil[] = LIEUX_MSE.map((l) => ({
  ...l,
  couleur: l.categorie === 'garage' ? COULEURS_GARAGE[l.id.split('-').pop()!] : undefined,
}))
accueil.definirLieux(lieux)

const journal = document.getElementById('journal')!
const auto = document.getElementById('chk-auto') as HTMLInputElement
let focus: number | null = null
accueil.surSelection((s) => {
  if (s.type === 'pont') {
    journal.textContent = `Pont ${s.pont}`
    if (auto.checked) focaliser(focus === s.pont ? null : s.pont)
  } else {
    const l = LIEUX_MSE.find((x) => x.id === s.id)
    journal.textContent = `Lieu « ${l?.nom ?? s.id} » (pont ${l?.pont}, ${l?.approximatif ? 'position approximative' : 'position relevée'})`
    if (auto.checked && l) focaliser(l.pont)
  }
})

const boutonsPonts = document.getElementById('ponts')!
function focaliser(p: number | null) {
  focus = p
  accueil.focaliserPont(p)
  for (const b of boutonsPonts.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.pont === String(p ?? 'tous')))
}

let eclate = true
const btnEclater = document.getElementById('btn-eclater')!
btnEclater.addEventListener('click', () => {
  eclate = !eclate
  accueil.eclater(eclate)
  btnEclater.setAttribute('aria-pressed', String(eclate))
})

// SIMULATION : position fictive pour tester l'affichage (aucun capteur n'est lu sur cette page)
document.getElementById('btn-vous')!.addEventListener('click', () => accueil.definirVous({ pont: 9, x: 80, y: 2, rayon: 18 }))
document.getElementById('btn-vous-pont')!.addEventListener('click', () => accueil.definirVous({ pont: 7 }))
document.getElementById('btn-effacer')!.addEventListener('click', () => accueil.definirVous(null))

const telephone = document.getElementById('telephone')!
const btnTaille = document.getElementById('btn-taille')!
btnTaille.addEventListener('click', () => {
  telephone.classList.toggle('large')
  btnTaille.textContent = `Format : ${telephone.classList.contains('large') ? 'tablette / ordinateur' : 'téléphone'}`
})

const perf = document.getElementById('perf')!
accueil.pret.then(() => {
  for (const n of ['tous', ...accueil.numerosPonts.slice().reverse()]) {
    const b = document.createElement('button')
    b.dataset.pont = String(n)
    b.textContent = n === 'tous' ? 'Tous' : String(n)
    b.addEventListener('click', () => focaliser(n === 'tous' ? null : Number(n)))
    boutonsPonts.append(b)
  }
  focaliser(null)
  // Mesure grossière des images par seconde et des appels de dessin
  let images = 0
  let t0 = performance.now()
  const compter = () => {
    images++
    const t = performance.now()
    if (t - t0 > 1000) {
      const i = accueil.infoRendu
      perf.textContent = `${Math.round((images * 1000) / (t - t0))} images/s · ${i.appels} appels de dessin · ${i.triangles.toLocaleString('fr-FR')} triangles`
      images = 0
      t0 = t
    }
    requestAnimationFrame(compter)
  }
  requestAnimationFrame(compter)
}, (e) => (perf.textContent = `Erreur : ${e}`))
