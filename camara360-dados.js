// Firestore da página da câmara (camara360.html). Fica em docs/ do site, ao lado de config.js.
import { FIREBASE_CONFIG } from './config.js?v=7';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const [{ initializeApp }, au, fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
const app = initializeApp(FIREBASE_CONFIG), auth = au.getAuth(app), db = fs.getFirestore(app);
const D = (id) => fs.doc(db, 'camara360', id), ler = async (id) => { const s = await fs.getDoc(D(id)); return s.exists() ? s.data() : null; };
export const aoMudarConta = (f) => au.onAuthStateChanged(auth, (u) => f(u && !u.isAnonymous ? u.email : null));
export const entrar = () => au.signInWithPopup(auth, new au.GoogleAuthProvider());
export const verEstado = (f, erro) => fs.onSnapshot(D('estado'), (s) => f(s.exists() ? s.data() : null), erro);   // 1 leitura por mudança
export const pedidos = async () => (await fs.getDocs(fs.collection(db, 'camara360pedidos'))).docs.map((d) => ({ uid: d.id, ...d.data() }));
export async function aprovar(uid) {
  await fs.setDoc(D('aparelho'), { uid, ts: Date.now() });
  await fs.deleteDoc(fs.doc(db, 'camara360pedidos', uid));
}
export const recusar = (uid) => fs.deleteDoc(fs.doc(db, 'camara360pedidos', uid));
export const ordenar = (o) => fs.setDoc(D('ordem'), o);
export const recente = async () => (await Promise.all(Array.from({ length: 20 }, (_, i) => ler('d' + String(i).padStart(2, '0'))))).filter(Boolean).sort((a, b) => a.seq - b.seq);
export const completo = async () => (await Promise.all([0, 1, 2, 3].map((i) => ler('c' + i)))).filter(Boolean);
