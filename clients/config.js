// Dades públiques del projecte de Supabase. Van a part perquè /compte.js les pugui fer servir
// sense carregar tota la llibreria de Supabase a les pàgines del portfolio.
export const SUPABASE_URL = 'https://mybpxhhpuptovfudjdky.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_IKdBG3gfUHivDYLgs99sHA_5KXVeN1O';
// Clau on supabase-js desa la sessió al navegador.
export const SESSION_KEY = 'sb-mybpxhhpuptovfudjdky-auth-token';
// 'admin' o 'client' quan la sessió té accés a l'àrea (el posa qui comprova my_status()).
export const ROLE_KEY = 'compte:rol';
export const AVATARS = 'avatars';
export const avatarUrl = (path) => (path ? `${SUPABASE_URL}/storage/v1/object/public/${AVATARS}/${path.split('/').map(encodeURIComponent).join('/')}` : '');
