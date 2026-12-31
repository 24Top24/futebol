// Configuração do Firebase (Consola Firebase → Configurações do projeto → Seus apps → site).
// Estes valores NÃO são segredos (vão sempre para o browser); a segurança está nas regras do Firestore.
// Com null, a app corre em MODO DEMO (dados só neste browser, sem login).
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCOVAmj8yBD4lxLH2htt7QSwfEOepC8D3Q',
  authDomain: 'futebolada-semanal.firebaseapp.com',
  projectId: 'futebolada-semanal',
  storageBucket: 'futebolada-semanal.firebasestorage.app',
  messagingSenderId: '745901931186',
  appId: '1:745901931186:web:7bd7c78e5fb228e2d3a7ab',
};

// 🔔 Avisos no telemóvel (v179): endereço do Cloudflare Worker que envia as notificações (futebol-codigo/avisos-worker).
// Vazio = a app não chama o Worker (os avisos e lembretes de 30 em 30 min continuam, se o Worker estiver publicado).
export const AVISOS_URL = 'https://futebolada-avisos.futebolada-avisos.workers.dev';
