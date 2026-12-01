// La CDN de la NASA no siempre envía la cabecera CORS, así que el navegador a veces bloquea
// el JSON de manejos. El proxy de Vite (incluido, sin instalar nada) lo pide desde nuestro
// servidor: el navegador lee /nasa/... como si fuera nuestro.
// El proxy se presenta con un nombre genérico propio (la CDN rechaza a "HeadlessChrome",
// el navegador invisible de npm run check).
const nasaProxy = {
  '/nasa': {
    target: 'https://mars.nasa.gov',
    changeOrigin: true,
    headers: { 'user-agent': 'vite-dev-proxy' },
    rewrite: (path) => path.replace(/^\/nasa/, ''),
  },
};

export default {
  base: './', // rutas relativas: funciona también en https://usuario.github.io/repositorio/
  server: { proxy: nasaProxy },
  preview: { proxy: nasaProxy },
};
