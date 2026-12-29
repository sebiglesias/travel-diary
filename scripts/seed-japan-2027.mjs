#!/usr/bin/env node
/**
 * Seeds the 26-day "Japón 2027" draft itinerary into Travel Diary via the live API.
 * Usage:
 *   API_URL=https://travel-diary-api.sebo-iglesias96.workers.dev \
 *   SEED_EMAIL=sebo.iglesias96@gmail.com \
 *   SEED_PASSWORD=<password> \
 *   node scripts/seed-japan-2027.mjs
 */

const API_URL = (
  process.env.API_URL || 'https://travel-diary-api.sebo-iglesias96.workers.dev'
).replace(/\/+$/, '');
const EMAIL = process.env.SEED_EMAIL || 'sebo.iglesias96@gmail.com';
const PASSWORD = process.env.SEED_PASSWORD;
const DISPLAY_NAME = process.env.SEED_NAME || 'Sebastián Iglesias';

if (!PASSWORD) {
  console.error('Set SEED_PASSWORD env var before running.');
  process.exit(1);
}

const JAPAN_DAYS = [
  {
    day_number: 1,
    date: '2027-01-30',
    title: 'Despegue desde Buenos Aires (EZE 16:45)',
    base_city: 'Buenos Aires (EZE)',
    hotel: 'Noche en vuelo Air Canada AC 91 (B787-9)',
    transport_mode: 'flight',
    lat: -34.8222,
    lng: -58.5358,
    zoom: 6.5,
    pitch: 25,
    summary: 'Encuentro en Terminal P de Ezeiza (13:45) y salida rumbo a Toronto.',
    chronicle:
      '¡Arranca el viaje a Japón 2027! Encuentro grupal en Ezeiza Terminal P con 3 horas de anticipación. Despegue 16:45 en el vuelo Air Canada AC 91 (Boeing 787-9 Dreamliner) rumbo a Toronto (15h 05m).',
    stops: [
      { name: 'Aeropuerto Internacional Ezeiza (EZE)', category: 'transport', lat: -34.8222, lng: -58.5358, notes: 'Vuelo AC 91 · Salida 16:45' },
    ],
  },
  {
    day_number: 2,
    date: '2027-01-31',
    title: 'Escala en Toronto (YYZ) y vuelo a Tokio Haneda',
    base_city: 'Toronto (YYZ)',
    hotel: 'Noche en vuelo Air Canada AC 1 (B777-300ER)',
    transport_mode: 'flight',
    lat: 43.6777,
    lng: -79.6248,
    zoom: 6.0,
    pitch: 25,
    summary: 'Escala de 6h 50m en Terminal 1 y cruce del Pacífico + línea de fecha.',
    chronicle:
      'Llegada a Toronto Pearson (YYZ T-1) a las 05:50. Desayuno y almuerzo relajado en terminal durante la escala de 6h 50m. A las 12:40 despega el AC 1 hacia Tokio Haneda (14h cruzando el Pacífico y la línea internacional de cambio de fecha).',
    stops: [
      { name: 'Toronto Pearson Terminal 1 (YYZ)', category: 'transport', lat: 43.6777, lng: -79.6248, notes: 'Escala 05:50 – 12:40 · Conexión AC 1' },
    ],
  },
  {
    day_number: 3,
    date: '2027-02-01',
    title: 'Aterrizaje en Tokio Haneda y primera noche en Shinjuku',
    base_city: 'Tokio (Oeste)',
    hotel: 'Tokyu Stay / Sotetsu Fresa Inn Shinjuku',
    transport_mode: 'flight',
    lat: 35.6938,
    lng: 139.7034,
    zoom: 13.5,
    pitch: 50,
    summary: 'Aterrizaje HND T-3 (16:40), Suica digital, tren a Shinjuku y ramen en Omoide Yokocho.',
    chronicle:
      '¡Pisamos Japón! Aterrizaje en Haneda T-3 a las 16:40, trámites de aduana, activación de Suica digital y tren directo a Shinjuku (35 min). Check-in en el hotel y primer paseo nocturno bajo los neones: foto con Godzilla y primer ramen + yakitori en los callejones de Omoide Yokocho.',
    stops: [
      { name: 'Aeropuerto Tokio Haneda (HND T-3)', category: 'transport', lat: 35.5494, lng: 139.7798, notes: 'Aterrizaje 16:40' },
      { name: 'Omoide Yokocho', category: 'food', lat: 35.693, lng: 139.6995, notes: 'Primer ramen y brochetas yakitori' },
      { name: 'Cabeza de Godzilla (Kabukicho)', category: 'sight', lat: 35.6951, lng: 139.702, notes: 'Foto clásica de bienvenida a Shinjuku' },
    ],
  },
  {
    day_number: 4,
    date: '2027-02-02',
    title: 'Meiji Jingu, Harajuku, Shibuya Sky y Pokémon Center',
    base_city: 'Tokio (Oeste)',
    hotel: 'Tokyu Stay / Sotetsu Fresa Inn Shinjuku',
    transport_mode: 'train',
    lat: 35.6595,
    lng: 139.7004,
    zoom: 14.0,
    pitch: 52,
    summary: 'Santuario Meiji Jingu, Takeshita Street, Pokémon Center Shibuya y atardecer en Shibuya Sky.',
    chronicle:
      'Mañana entre los cedros gigantes del Santuario Meiji Jingu y paseo por Harajuku y Takeshita Street. Almuerzo de katsu curry en Shibuya, parada obligada en PARCO (Pokémon Center con Mewtwo criogénico + Nintendo Tokyo) y turno 16:30 en el mirador Shibuya Sky para ver caer el sol sobre Tokio.',
    stops: [
      { name: 'Meiji Jingu', category: 'sight', lat: 35.6764, lng: 139.6993, notes: 'Bosque sagrado en medio de Tokio' },
      { name: 'Pokémon Center Shibuya (PARCO)', category: 'tcg', lat: 35.662, lng: 139.6987, notes: 'Mewtwo + Nintendo Tokyo' },
      { name: 'Shibuya Sky', category: 'sight', lat: 35.6584, lng: 139.7022, notes: 'Atardecer 360° (reservar 30 días antes)' },
    ],
  },
  {
    day_number: 5,
    date: '2027-02-03',
    title: 'Festival Setsubun en Zojo-ji y Meca de MTG en Hareruya',
    base_city: 'Tokio (Oeste)',
    hotel: 'Tokyu Stay / Sotetsu Fresa Inn Shinjuku',
    transport_mode: 'train',
    lat: 35.7128,
    lng: 139.7038,
    zoom: 13.8,
    pitch: 48,
    summary: 'Celebración tradicional de Setsubun frente a Tokyo Tower y tarde en Hareruya Tournament Center.',
    chronicle:
      '3 de febrero: día único de Setsubun en el templo Zojo-ji (lanzamiento tradicional de soja para ahuyentar demonios, con la Torre de Tokio detrás). Luego rumbo a Takadanobaba para visitar Hareruya Tournament Center Tokyo (la tienda de Magic más grande del mundo) y tarde en Koreatown (Shin-Okubo).',
    stops: [
      { name: 'Templo Zojo-ji (Setsubun)', category: 'sight', lat: 35.6574, lng: 139.7482, notes: 'Festival anual del 3 de febrero' },
      { name: 'Hareruya Tournament Center Tokyo', category: 'tcg', lat: 35.7133, lng: 139.7042, notes: '+300 mesas de MTG y singles JP' },
      { name: 'Shin-Okubo (Koreatown)', category: 'food', lat: 35.7013, lng: 139.7003, notes: 'Pollo frito coreano y bingsu' },
    ],
  },
  {
    day_number: 6,
    date: '2027-02-04',
    title: 'Nakano Broadway, Shimokitazawa vintage y Golden Gai',
    base_city: 'Tokio (Oeste)',
    hotel: 'Tokyu Stay / Sotetsu Fresa Inn Shinjuku',
    transport_mode: 'train',
    lat: 35.709,
    lng: 139.6657,
    zoom: 13.6,
    pitch: 46,
    summary: 'Cacería retro en Mandarake/Nakano, tarde bohemia en Shimokitazawa y noche de bares en Golden Gai.',
    chronicle:
      'Mañana en el laberinto friki de Nakano Broadway buscando joyas retro y cartas de los 90s en Mandarake. Tarde relajada de cafés, vinilos y ropa vintage en Shimokitazawa. Noche recorriendo los diminutos bares de Golden Gai y preparando mochilas para Hakone (valijas grandes despachadas a Kioto por Takkyubin).',
    stops: [
      { name: 'Nakano Broadway (Mandarake)', category: 'tcg', lat: 35.7091, lng: 139.6656, notes: 'Cartas vintage y coleccionables' },
      { name: 'Shimokitazawa', category: 'shopping', lat: 35.6617, lng: 139.6679, notes: 'Ropa vintage, vinilos y curry de autor' },
      { name: 'Golden Gai', category: 'food', lat: 35.6941, lng: 139.7047, notes: 'Callejones de micro-bares en Shinjuku' },
    ],
  },
  {
    day_number: 7,
    date: '2027-02-05',
    title: 'Hakone, Monte Fuji, Lago Ashi y noche en Ryokan con Onsen',
    base_city: 'Hakone (Monte Fuji)',
    hotel: 'Ryokan Onsen Hotel Okada (Media pensión Kaiseki)',
    transport_mode: 'train',
    lat: 35.2324,
    lng: 139.0268,
    zoom: 12.2,
    pitch: 52,
    summary: 'Tren Romancecar, teleférico Owakudani, barco en Lago Ashi con vista al Fuji y cena Kaiseki.',
    chronicle:
      'Despacho de valijas grandes a Kioto y salida livianos en el tren Romancecar a Hakone. Teleférico sobre el valle volcánico de Owakudani (huevos negros), cruce en barco por el Lago Ashi buscando el Monte Fuji despejado en invierno. Cierre soñado: aguas termales Onsen en yukata y banquete tradicional Kaiseki.',
    stops: [
      { name: 'Owakudani', category: 'nature', lat: 35.2442, lng: 139.0193, notes: 'Fumarolas volcánicas y huevos negros' },
      { name: 'Lago Ashi & Santuario Hakone', category: 'sight', lat: 35.2046, lng: 139.0253, notes: 'Torii rojo sobre el agua y vista al Fuji' },
      { name: 'Hakone Yumoto Onsen Hotel Okada', category: 'hotel', lat: 35.2266, lng: 139.0987, notes: '5 baños onsen y cena Kaiseki' },
    ],
  },
  {
    day_number: 8,
    date: '2027-02-06',
    title: 'Shinkansen a Kioto y atardecer en Gion y Pontocho',
    base_city: 'Kioto',
    hotel: 'Onyado Nono Kyoto Shichijo Natural Hot Spring',
    transport_mode: 'shinkansen',
    lat: 35.0037,
    lng: 135.775,
    zoom: 13.4,
    pitch: 46,
    summary: 'Bala desde Odawara a Kioto (2h), hotel 100% tatami, barrio de geishas Gion y canal Pontocho.',
    chronicle:
      'Bus a Odawara y nuestro primer Shinkansen rumbo a la antigua capital imperial (2 horas con bento a bordo). Check-in en Onyado Nono (todo el hotel cubierto de tatami y onsen natural) donde ya nos esperan las valijas. Tarde-noche caminando por el santuario Yasaka, las calles de madera de Gion y cena junto al canal Pontocho.',
    stops: [
      { name: 'Onyado Nono Kyoto Shichijo', category: 'hotel', lat: 34.9896, lng: 135.7586, notes: 'Tatami, onsen y ramen nocturno gratis' },
      { name: 'Barrio Gion & Santuario Yasaka', category: 'sight', lat: 35.0037, lng: 135.7785, notes: 'Casas machiya y faroles al atardecer' },
      { name: 'Callejón Pontocho', category: 'food', lat: 35.0063, lng: 135.7711, notes: 'Cena tradicional junto al río Kamo' },
    ],
  },
  {
    day_number: 9,
    date: '2027-02-07',
    title: 'Fushimi Inari al amanecer, Kiyomizu-dera y Mercado Nishiki',
    base_city: 'Kioto',
    hotel: 'Onyado Nono Kyoto Shichijo Natural Hot Spring',
    transport_mode: 'train',
    lat: 34.9671,
    lng: 135.7727,
    zoom: 13.8,
    pitch: 50,
    summary: 'Madrugón para los 10.000 toriis bermellón, calles históricas Ninenzaka y street food en Nishiki.',
    chronicle:
      'Madrugamos 07:15 para caminar entre los miles de portales torii de Fushimi Inari casi en silencio. Luego subida hacia el templo Kiyomizu-dera y paseo por las cuestas empedradas de Sannenzaka y Ninenzaka. A la tarde, degustación callejera por los puestos del Mercado Nishiki.',
    stops: [
      { name: 'Fushimi Inari Taisha', category: 'sight', lat: 34.9671, lng: 135.7727, notes: '07:15 AM para caminar sin multitudes' },
      { name: 'Kiyomizu-dera & Ninenzaka', category: 'sight', lat: 34.9949, lng: 135.785, notes: 'Balcón de madera y callejones históricos' },
      { name: 'Mercado Nishiki', category: 'food', lat: 35.005, lng: 135.7649, notes: 'La cocina de Kioto: brochetas, wagyu y matcha' },
    ],
  },
  {
    day_number: 10,
    date: '2027-02-08',
    title: 'Bosque de Bambú de Arashiyama y Pabellón Dorado (Kinkaku-ji)',
    base_city: 'Kioto',
    hotel: 'Onyado Nono Kyoto Shichijo Natural Hot Spring',
    transport_mode: 'train',
    lat: 35.0169,
    lng: 135.6713,
    zoom: 13.2,
    pitch: 46,
    summary: 'Bambú gigante, parque de monos con vista a Kioto, Kinkaku-ji y Pokémon Center Kyoto.',
    chronicle:
      'Tren temprano a Arashiyama para recorrer el bosque de bambú y subir al mirador del parque de monos Iwatayama. Almuerzo de soba caliente y cruce hacia el norte para ver brillar el Pabellón Dorado (Kinkaku-ji) reflejado en el estanque. Parada final en Pokémon Center Kyoto (Pikachu Maiko).',
    stops: [
      { name: 'Bosque de Bambú de Arashiyama', category: 'nature', lat: 35.0169, lng: 135.6713, notes: 'Llegar 08:30 AM' },
      { name: 'Kinkaku-ji (Pabellón Dorado)', category: 'sight', lat: 35.0394, lng: 135.7292, notes: 'Cubierto en pan de oro puro' },
      { name: 'Pokémon Center Kyoto', category: 'tcg', lat: 35.0038, lng: 135.7598, notes: 'Merch exclusivo de Pikachu Geisha' },
    ],
  },
  {
    day_number: 11,
    date: '2027-02-09',
    title: 'Excursión a Nara (ciervos y Gran Buda) y matcha en Uji',
    base_city: 'Nara y Uji',
    hotel: 'Onyado Nono Kyoto Shichijo Natural Hot Spring',
    transport_mode: 'train',
    lat: 34.6851,
    lng: 135.843,
    zoom: 13.0,
    pitch: 45,
    summary: 'Parque de Nara, Gran Buda de bronce en Todai-ji y capital mundial del té verde en Uji.',
    chronicle:
      'Ida y vuelta en tren JR Nara Line. Mañana alimentando a los ciervos sagrados del Parque de Nara y asombrándonos con la escala monumental del templo Todai-ji y su Gran Buda. A la tarde parada en Uji para conocer el templo Byodo-in (el de la moneda de 10 yenes) y probar helados y dulces de matcha ceremonial.',
    stops: [
      { name: 'Templo Todai-ji & Parque de Nara', category: 'sight', lat: 34.689, lng: 135.8398, notes: 'Ciervos libres y Gran Buda' },
      { name: 'Templo Byodo-in (Uji)', category: 'sight', lat: 34.8893, lng: 135.8077, notes: 'Capital del matcha japonés' },
    ],
  },
  {
    day_number: 12,
    date: '2027-02-10',
    title: 'Castillo Samurái de Nijo y jardín zen de Ryoan-ji',
    base_city: 'Kioto',
    hotel: 'Onyado Nono Kyoto Shichijo Natural Hot Spring',
    transport_mode: 'train',
    lat: 35.0142,
    lng: 135.7482,
    zoom: 13.6,
    pitch: 46,
    summary: 'Pisos de ruiseñor en Nijo, rocas zen de Ryoan-ji y última noche en Kioto.',
    chronicle:
      'Última jornada tranquila en Kioto recorriendo el Palacio Ninomaru del Castillo de Nijo (con sus famosos pisos de madera que cantan al caminar) y el jardín seco de piedras de Ryoan-ji. Cena de despedida en el centro antes de saltar a Osaka.',
    stops: [
      { name: 'Castillo de Nijo', category: 'sight', lat: 35.0142, lng: 135.7482, notes: 'Antigua residencia del Shogun' },
      { name: 'Templo Ryoan-ji', category: 'sight', lat: 35.0345, lng: 135.7183, notes: 'El jardín zen de rocas más famoso de Japón' },
    ],
  },
  {
    day_number: 13,
    date: '2027-02-11',
    title: 'Llegada a Osaka: Dotonbori, cartel de Glico y Umeda Sky',
    base_city: 'Osaka',
    hotel: 'Sotetsu Grand Fresa Osaka-Namba',
    transport_mode: 'train',
    lat: 34.6687,
    lng: 135.5013,
    zoom: 13.8,
    pitch: 50,
    summary: 'Tren rápido de 30 min a Osaka, takoyaki caliente, Umeda Sky y noche de neones en Dotonbori.',
    chronicle:
      'Check-out en Kioto y tren rápido directo a Osaka (30 min). Nos instalamos en Namba, a pasos de todo. Primeros takoyaki humeantes en Dotonbori, vistas panorámicas desde Umeda Sky Building, primer vistazo a Denden Town y noche a puro neón frente al corredor de Glico.',
    stops: [
      { name: 'Dotonbori & Cartel Glico', category: 'food', lat: 34.6687, lng: 135.5013, notes: 'Takoyaki, okonomiyaki y neones' },
      { name: 'Umeda Sky Building', category: 'sight', lat: 34.7053, lng: 135.4897, notes: 'Observatorio flotante de Osaka' },
    ],
  },
  {
    day_number: 14,
    date: '2027-02-12',
    title: 'Denden Town TCG, Mercado Kuromon y noche retro en Shinsekai',
    base_city: 'Osaka',
    hotel: 'Sotetsu Grand Fresa Osaka-Namba',
    transport_mode: 'walk',
    lat: 34.6611,
    lng: 135.5063,
    zoom: 14.2,
    pitch: 46,
    summary: 'Singles TCG en Denden Town, mariscos en Kuromon Ichiba, calle de cuchillos y kushikatsu en Shinsekai.',
    chronicle:
      'Todo a pie desde Namba: mañana de exploración entre las tiendas de cartas de Denden Town (Dragon Star, Card Labo, Big Magic, Hareruya Osaka) y festín de ostras, vieiras y wagyu en el Mercado Kuromon. Tarde mirando cuchillos artesanales en Doguyasuji y cena de kushikatsu con cerveza bajo la torre Tsutenkaku en Shinsekai.',
    stops: [
      { name: 'Denden Town (Nipponbashi)', category: 'tcg', lat: 34.6598, lng: 135.5061, notes: 'Dragon Star, Card Labo, Hareruya Osaka' },
      { name: 'Mercado Kuromon Ichiba', category: 'food', lat: 34.6654, lng: 135.5066, notes: 'Mariscos frescos y brochetas Kobe' },
      { name: 'Shinsekai & Torre Tsutenkaku', category: 'sight', lat: 34.6525, lng: 135.5063, notes: 'Barrio retro y kushikatsu' },
    ],
  },
  {
    day_number: 15,
    date: '2027-02-13',
    title: 'Shinkansen a Hiroshima y Torii flotante de Isla Miyajima',
    base_city: 'Hiroshima / Miyajima',
    hotel: 'Sotetsu Grand Fresa Osaka-Namba',
    transport_mode: 'shinkansen',
    lat: 34.296,
    lng: 132.3198,
    zoom: 12.2,
    pitch: 48,
    summary: 'Parque Memorial de la Paz, okonomiyaki estilo Hiroshima y ferry al Santuario Itsukushima.',
    chronicle:
      'Salida temprana en Shinkansen desde Shin-Osaka hasta Hiroshima (1h 25m). Mañana emotiva recorriendo la Cúpula de la Bomba Atómica y el Museo de la Paz. Almuerzo de okonomiyaki estilo Hiroshima (con fideos) y ferry hacia la isla sagrada de Miyajima para ver el icónico Torii flotante de Itsukushima y probar ostras asadas.',
    stops: [
      { name: 'Parque Memorial de la Paz (Hiroshima)', category: 'sight', lat: 34.3955, lng: 132.4536, notes: 'Cúpula Genbaku y Museo de la Paz' },
      { name: 'Gran Torii de Itsukushima (Miyajima)', category: 'sight', lat: 34.296, lng: 132.3198, notes: 'Ferry directo y atardecer sobre el mar interior' },
    ],
  },
  {
    day_number: 16,
    date: '2027-02-14',
    title: 'Castillo de Osaka, Shinsaibashi y Pokémon Center Osaka DX',
    base_city: 'Osaka',
    hotel: 'Sotetsu Grand Fresa Osaka-Namba',
    transport_mode: 'train',
    lat: 34.6873,
    lng: 135.5262,
    zoom: 13.6,
    pitch: 48,
    summary: 'Murallas del Castillo de Osaka, galería Shinsaibashi-suji, Pokémon Center DX y yakiniku.',
    chronicle:
      'Mañana caminando por los fosos y murallas ciclópeas del Castillo de Osaka. Almuerzo y paseo por la galería cubierta Shinsaibashi-suji con parada en Pokémon Center Osaka DX (Daimaru 9F). Noche de cierre en Osaka con parrilla japonesa yakiniku y bares por Namba.',
    stops: [
      { name: 'Castillo de Osaka', category: 'sight', lat: 34.6873, lng: 135.5262, notes: 'Parque histórico y vistas desde la torre' },
      { name: 'Pokémon Center Osaka DX (Shinsaibashi)', category: 'tcg', lat: 34.6736, lng: 135.5008, notes: 'Daimaru Shinsaibashi 9F' },
    ],
  },
  {
    day_number: 17,
    date: '2027-02-15',
    title: 'Rumbo a los Alpes Nevados: Kanazawa, Kenroku-en y Samuráis',
    base_city: 'Kanazawa',
    hotel: 'Daiwa Roynet Hotel Kanazawa-eki',
    transport_mode: 'train',
    lat: 36.5621,
    lng: 136.6626,
    zoom: 13.4,
    pitch: 46,
    summary: 'Tren expreso a la costa del Mar de Japón, kaisen-don en Omicho y jardín Kenroku-en nevado.',
    chronicle:
      'Dejamos Kansai rumbo al norte nevado. Llegada a Kanazawa, almuerzo de kaisen-don (mariscos ultra frescos del Mar de Japón) en el Mercado Omicho y tarde maravillosa en el jardín Kenroku-en con los árboles protegidos por cuerdas yukitsuri contra la nieve, seguido por el distrito samurái de Nagamachi.',
    stops: [
      { name: 'Mercado Omicho', category: 'food', lat: 36.5717, lng: 136.6565, notes: 'Kaisen-don y cangrejo de invierno' },
      { name: 'Jardín Kenroku-en', category: 'nature', lat: 36.5621, lng: 136.6626, notes: 'Uno de los 3 grandes jardines de Japón, en invierno' },
      { name: 'Distrito Samurái Nagamachi', category: 'sight', lat: 36.5641, lng: 136.6502, notes: 'Muros de adobe y nieve' },
    ],
  },
  {
    day_number: 18,
    date: '2027-02-16',
    title: 'Shirakawa-go bajo la nieve (UNESCO) y Higashi Chaya',
    base_city: 'Shirakawa-go',
    hotel: 'Daiwa Roynet Hotel Kanazawa-eki',
    transport_mode: 'bus',
    lat: 36.2578,
    lng: 136.9062,
    zoom: 13.5,
    pitch: 52,
    summary: 'Aldea alpina de techos de paja gassho-zukuri nevada, carne Hida beef y distrito de geishas.',
    chronicle:
      'Bus temprano atravesando túneles alpinos hasta la aldea de cuento de Shirakawa-go (Patrimonio UNESCO), con sus casas de techos empinados cubiertas de nieve profunda. Almuerzo de carne de buey de Hida a la parrilla y regreso a Kanazawa para cerrar el día en las casas de té de Higashi Chaya (helado con lámina de oro 24k).',
    stops: [
      { name: 'Aldea Histórica Shirakawa-go', category: 'nature', lat: 36.2578, lng: 136.9062, notes: 'Mirador panorámico y casas gassho-zukuri' },
      { name: 'Distrito Higashi Chaya (Kanazawa)', category: 'sight', lat: 36.5726, lng: 136.6669, notes: 'Casas de té y helado con oro 24k' },
    ],
  },
  {
    day_number: 19,
    date: '2027-02-17',
    title: 'Shinkansen Hokuriku a Tokio Este: Ueno y luces de Akihabara',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'shinkansen',
    lat: 35.7089,
    lng: 139.7745,
    zoom: 13.8,
    pitch: 48,
    summary: 'Regreso a Tokio en tren bala atravesando montañas nevadas, mercado Ameyoko y primera noche en Akihabara.',
    chronicle:
      'Shinkansen Hokuriku directo desde Kanazawa hasta Tokio (2h 30m). Check-in en nuestra base final en Ueno/Okachimachi (con onsen en la azotea). Tarde recorriendo los puestos del mercado Ameyoko bajo las vías y primera inmersión nocturna en los neones de Akihabara.',
    stops: [
      { name: 'Mercado Ameyoko (Ueno)', category: 'food', lat: 35.7105, lng: 139.7746, notes: 'Street food, yakitori y compras' },
      { name: 'Akihabara Electric Town', category: 'tcg', lat: 35.6984, lng: 139.7731, notes: 'Luces nocturnas y edificios arcade' },
    ],
  },
  {
    day_number: 20,
    date: '2027-02-18',
    title: 'Desembarco total en Akihabara: Hareruya 2 y Radio Kaikan',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'walk',
    lat: 35.6989,
    lng: 139.772,
    zoom: 14.6,
    pitch: 50,
    summary: 'Hareruya 2 (6 pisos de Pokémon TCG), Radio Kaikan, Kanda Myojin, 2k540 y tonkatsu en Marugo.',
    chronicle:
      'Día estrella en Akihabara: santuario Kanda Myojin y galería artesanal 2k540 por la mañana, almuerzo de tonkatsu en Marugo y maratón por Hareruya 2 (6 pisos dedicados 100% a Pokémon TCG), Radio Kaikan, Surugaya y arcades retro en Super Potato.',
    stops: [
      { name: 'Hareruya 2 (6 pisos Pokémon TCG)', category: 'tcg', lat: 35.6989, lng: 139.7717, notes: 'Pasaporte en mano para Tax-Free' },
      { name: 'Akihabara Radio Kaikan', category: 'tcg', lat: 35.6979, lng: 139.7719, notes: 'AmiAmi, Big Magic y vitrinas' },
      { name: 'Santuario Kanda Myojin', category: 'sight', lat: 35.702, lng: 139.7679, notes: 'Patrono de la tecnología en Akihabara' },
    ],
  },
  {
    day_number: 21,
    date: '2027-02-19',
    title: 'Ikebukuro Sunshine City (Pokémon Card Station) y Ginza',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'train',
    lat: 35.729,
    lng: 139.7196,
    zoom: 13.5,
    pitch: 48,
    summary: 'Pokémon Center Mega Tokyo, Card Station oficial, tarde de arquitectura y papelería Itoya en Ginza.',
    chronicle:
      'Mañana en Sunshine City (Ikebukuro): Pokémon Center Mega Tokyo, Pokémon Card Station y acuario en la azotea. A la tarde bajamos hacia la elegancia de Ginza para recorrer el Uniqlo de 12 pisos, la papelería Itoya y cenar sushi en cinta giratoria de primera en Nemuro Hanamaru.',
    stops: [
      { name: 'Pokémon Center Mega Tokyo (Sunshine City)', category: 'tcg', lat: 35.729, lng: 139.7196, notes: 'Card Station oficial y producto sellado' },
      { name: 'Ginza & Papelería Itoya', category: 'shopping', lat: 35.6728, lng: 139.7672, notes: 'Uniqlo flagship 12 pisos y sushi Nemuro' },
    ],
  },
  {
    day_number: 22,
    date: '2027-02-20',
    title: 'TeamLab Planets, Templo Senso-ji en Asakusa y Skytree',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'train',
    lat: 35.7148,
    lng: 139.7967,
    zoom: 13.6,
    pitch: 50,
    summary: 'Arte inmersivo caminando por agua en Toyosu, melonpan y templo Senso-ji en Asakusa.',
    chronicle:
      'Mañana sensorial en TeamLab Planets caminando descalzos entre agua, espejos y jardines flotantes. Almuerzo de soba y melonpan caliente con helado camino al templo Senso-ji (el más antiguo de Tokio) y fotos al atardecer con el Tokyo Skytree iluminado.',
    stops: [
      { name: 'TeamLab Planets TOKYO', category: 'sight', lat: 35.6491, lng: 139.7897, notes: 'Reservar entradas 20–30 días antes' },
      { name: 'Templo Senso-ji (Asakusa)', category: 'sight', lat: 35.7148, lng: 139.7967, notes: 'Puerta Kaminarimon y calle Nakamise' },
    ],
  },
  {
    day_number: 23,
    date: '2027-02-21',
    title: 'Pokémon Café Nihonbashi y atardecer en Roppongi Hills',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'train',
    lat: 35.6605,
    lng: 139.7292,
    zoom: 13.8,
    pitch: 52,
    summary: 'Almuerzo temático en Pokémon Café DX y panorámica nocturna de la Torre de Tokio desde Roppongi.',
    chronicle:
      'Mañana en Nihonbashi: Pokémon Center Tokyo DX y almuerzo en el Pokémon Café (reserva 31 días antes). Por la tarde cruzamos hacia Roppongi Hills para subir al mirador Tokyo City View y despedir el sol frente a la Torre de Tokio encendida.',
    stops: [
      { name: 'Pokémon Café & Center Tokyo DX', category: 'food', lat: 35.6812, lng: 139.7736, notes: 'Reserva exacta 31 días antes 18:00 JST' },
      { name: 'Roppongi Hills Tokyo City View', category: 'sight', lat: 35.6605, lng: 139.7292, notes: 'Mejor vista de la Torre de Tokio' },
    ],
  },
  {
    day_number: 24,
    date: '2027-02-22',
    title: 'Mega Don Quijote, empaque final y cena de clausura Wagyu + Karaoke',
    base_city: 'Tokio (Este)',
    hotel: 'Dormy Inn Ueno Okachimachi',
    transport_mode: 'walk',
    lat: 35.7074,
    lng: 139.7745,
    zoom: 14.2,
    pitch: 46,
    summary: 'Últimas rondas por Akihabara, souvenirs en Don Quijote y banquete final de wagyu y karaoke.',
    chronicle:
      'Mañana libre de compras finales y protección de cartas en toploaders para el equipaje de mano. Tarde de snacks, KitKats raros y souvenirs en Mega Don Quijote. Cerramos los 22 días en Japón con un banquete grupal de Wagyu Yakiniku y sesión épica de Karaoke.',
    stops: [
      { name: 'Don Quijote Ueno / Akihabara', category: 'shopping', lat: 35.7007, lng: 139.7716, notes: 'Souvenirs, matcha y snacks' },
    ],
  },
  {
    day_number: 25,
    date: '2027-02-23',
    title: 'Último paseo por Ueno Park y vuelo de regreso desde Haneda',
    base_city: 'Tokio -> Haneda (HND)',
    hotel: 'Noche en vuelo Air Canada AC 2 (B777-300ER)',
    transport_mode: 'flight',
    lat: 35.5494,
    lng: 139.7798,
    zoom: 11.5,
    pitch: 42,
    summary: 'Check-out tranquilo, caminata por Parque Ueno, almuerzo de despedida y despegue AC 2 (18:50).',
    chronicle:
      'Check-out por la mañana dejando las valijas en recepción. Paseo final por el Parque de Ueno y último ramen de despedida en Tokio. A las 15:30 salimos en tren hacia Haneda Terminal 3 para abordar el vuelo Air Canada AC 2 a las 18:50 rumbo a Toronto.',
    stops: [
      { name: 'Parque de Ueno', category: 'nature', lat: 35.7141, lng: 139.7741, notes: 'Última mañana en Tokio' },
      { name: 'Tokio Haneda Terminal 3 (HND)', category: 'transport', lat: 35.5494, lng: 139.7798, notes: 'Vuelo AC 2 · 18:50 a Toronto' },
    ],
  },
  {
    day_number: 26,
    date: '2027-02-24',
    title: 'Escala en Toronto y aterrizaje en Buenos Aires (EZE 15:05)',
    base_city: 'Buenos Aires (EZE)',
    hotel: 'Llegada a casa',
    transport_mode: 'flight',
    lat: -34.8222,
    lng: -58.5358,
    zoom: 6.5,
    pitch: 25,
    summary: 'Conexión en Toronto (5h 40m), vuelo AC 90 nocturno y llegada a Ezeiza a las 15:05.',
    chronicle:
      'Escala en Toronto Pearson (16:55 a 22:35 del 23/02) y tramo final AC 90 rumbo a casa. Aterrizaje en Ezeiza a las 15:05 del miércoles 24 de febrero con las valijas llenas de recuerdos, fotos y cartas.',
    stops: [
      { name: 'Aeropuerto Ezeiza (EZE) — Regreso', category: 'transport', lat: -34.8222, lng: -58.5358, notes: 'Aterrizaje 15:05 · Fin del viaje' },
    ],
  },
];

async function apiFetch(path, options = {}, token) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${path}: ${data.error || JSON.stringify(data)}`);
  return data;
}

async function run() {
  console.log(`Connecting to ${API_URL}...`);
  let auth;
  try {
    auth = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    });
    console.log(`Logged in as ${auth.user.email}`);
  } catch {
    auth = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: EMAIL, password: PASSWORD, display_name: DISPLAY_NAME }),
    });
    console.log(`Registered admin user ${auth.user.email}`);
  }

  const token = auth.token;
  let trip;
  try {
    const existing = await apiFetch('/api/trips/by-slug/japon-2027', {}, token);
    trip = existing.trip;
    if (existing.days.length >= 26) {
      console.log(`Trip "japon-2027" already seeded with ${existing.days.length} days. Skipping.`);
      return;
    }
    console.log(`Found partial trip "japon-2027" (${existing.days.length} days); deleting and recreating cleanly...`);
    await apiFetch(`/api/trips/${trip.id}`, { method: 'DELETE' }, token);
    trip = null;
  } catch {
    trip = null;
  }

  const created = await apiFetch(
    '/api/trips',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Japón 2027',
        slug: 'japon-2027',
        subtitle: '26 días · Tokio, Hakone, Kioto, Nara, Osaka, Hiroshima, Kanazawa y Shirakawa-go',
        description:
          'Borrador oficial del viaje a Japón Febrero 2027 (30 Ene – 24 Feb): vuelos Air Canada EZE-YYZ-HND, Shinkansen, templos, nieve en los Alpes Japoneses y tiendas TCG.',
        start_date: '2027-01-30',
        end_date: '2027-02-24',
        is_public: true,
        accent_color: '#dc2626',
      }),
    },
    token
  );
  trip = created.trip;
  console.log(`Created trip ${trip.id} (/${trip.slug})`);

  for (const d of JAPAN_DAYS) {
    const { stops, ...dayPayload } = d;
    const { day } = await apiFetch(
      `/api/trips/${trip.id}/days`,
      { method: 'POST', body: JSON.stringify(dayPayload) },
      token
    );
    for (const s of stops) {
      await apiFetch(
        `/api/days/${day.id}/stops`,
        { method: 'POST', body: JSON.stringify(s) },
        token
      );
    }
    console.log(`  ✓ Día ${d.day_number}: ${d.title} (${stops.length} paradas)`);
  }

  console.log(`\nDone! View at: https://sebiglesias.com.ar/travel-diary/?t=japon-2027`);
  console.log(`OG Share link: ${API_URL}/t/japon-2027`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
