// MOCK DATA for the Trips section until rally-api serves trips. Read it through `api/trips.ts`, never directly,
// so swapping in the real endpoint stays a one-file change.
// Padel events for the events landing page.
// Event facts (names, dates, venues, coordinates, sources) are real and were checked on `checked`.
// Packages and prices are demonstration content (EUR per person, flights excluded): label them as such
// and replace them with real inventory when it exists. No partners, ratings or VIP access are implied.

import type { Lang } from '../types';

type Text = Record<Lang, string>;

/** 'YYYY-MM-DD' for confirmed dates, 'YYYY-MM' for an expected month. */
export type EventDate = { status: 'confirmed'; start: string; end: string } | { status: 'expected'; month: string };
export type Video = { kind: 'file'; src: string; poster: string };
/** A YouTube video for the "Watch highlights" button. `id` is the YouTube video id. */
export interface Highlight { id: string; start: number; title: Text; channel: string }
/** `photo` is a base name: files are /photos/events/<photo>-960.webp and -1920.webp. */
export interface Media { photo: string; alt: Text; video?: Video }
/** Hotel levels, not star ratings. */
export type Hotel = 'standard' | 'superior' | 'premium';
export type Mode = 'watch' | 'play';
/** `price` is EUR per person, excluding flights. Demonstration content. */
export interface Package {
  id: string;
  name: Text;
  nights: number;
  hotel: Hotel;
  seats: Text | null;
  play: Text | null;
  extras: Text[];
  price: number;
  pick?: boolean;
}
export interface PadelEvent {
  id: string;
  name: Text;
  series: Text;
  modes: Mode[];
  city: Text;
  country: Text;
  venue: Text;
  lat: number;
  lon: number;
  date: EventDate;
  line: Text;
  /** What every package of this event includes. */
  included: Text[];
  /** Shown under the packages, e.g. that flights are not included. */
  note: Text;
  packages: Package[];
  media: Media;
  highlights: Highlight[];
  source: string;
  /** Date the event facts were checked, 'YYYY-MM-DD'. */
  checked: string;
  /** 1..4: order on the scroll flight. */
  featured?: number;
}

export const HOTEL: Record<Hotel, Text> = {
  standard: { he: 'מלון סטנדרט', en: 'Standard hotel' },
  superior: { he: 'מלון סופריור', en: 'Superior hotel' },
  premium: { he: 'מלון פרימיום', en: 'Premium hotel' },
};

const CHECKED = '2026-12-09';
const NO_FLIGHTS: Text = { he: 'טיסות מתל אביב לא כלולות.', en: 'Flights from Tel Aviv not included.' };

const T = (he: string, en: string): Text => ({ he, en });

// Items shared by every package.
const AIRPORT = T('הסעות משדה התעופה ובחזרה', 'Airport transfers both ways');
const BREAKFAST = T('ארוחת בוקר במלון', 'Hotel breakfast');
const CHAT = T('צ׳אט קבוצתי של הטיול באפליקציית Rally', 'Rally trip group chat in the app');
const MATCHDAY = T('הסעה למקום בימי המשחקים', 'Transfers to the venue on match days');
const GUIDE = T('מלווה פאדל מקומי במקום', 'Local padel guide on site');

const WATCH_INCLUDED = [AIRPORT, BREAKFAST, MATCHDAY, CHAT];
const PLAY_INCLUDED = [AIRPORT, BREAKFAST, GUIDE, CHAT];

// Seat wording stays generic: ticket categories only, no VIP access or player meetings.
const SEATS_2 = T('כרטיסים ל־2 סשנים', 'Tickets to 2 sessions');
const SEATS_FINALS = T('כרטיסים לחצאי הגמר ולגמר', 'Tickets to the semi-finals and finals');
const SEATS_BEST = T('המושבים הכי טובים שיש למכירה, מרבע הגמר ועד הגמר', 'Best available seats, quarter-finals to the final');
const CLUB_SESSION = T('סשן מגרש במועדון מקומי', 'A court session at a local club');
const CLINIC = T('קליניקת פאדל עם מאמן מקומי', 'Padel clinic with a local coach');
const DINNER = T('ארוחת ערב קבוצתית', 'Group dinner');
const PRIVATE = T('הסעה פרטית משדה התעופה', 'Private airport transfer');
const LATE = T('צ׳ק־אאוט מאוחר', 'Late checkout');

/** Three watch packages: weekend, finals (pick), courtside. */
function watch(
  nights: [number, number, number],
  prices: [number, number, number],
  best: Text = SEATS_BEST,
): Package[] {
  return [
    {
      id: 'weekend', name: T('סופ״ש', 'Weekend'), nights: nights[0], hotel: 'standard',
      seats: SEATS_2, play: null, extras: [], price: prices[0],
    },
    {
      id: 'finals', name: T('שלב ההכרעה', 'Finals'), nights: nights[1], hotel: 'superior',
      seats: SEATS_FINALS, play: CLUB_SESSION, extras: [DINNER], price: prices[1], pick: true,
    },
    {
      id: 'courtside', name: T('ליד המגרש', 'Courtside'), nights: nights[2], hotel: 'premium',
      seats: best, play: CLINIC, extras: [DINNER, PRIVATE, LATE], price: prices[2],
    },
  ];
}

/** Three play packages: entry, train (pick), camp. */
function play(
  nights: [number, number, number],
  prices: [number, number, number],
  entry: Text,
): Package[] {
  return [
    {
      id: 'play', name: T('משחקים', 'Play'), nights: nights[0], hotel: 'standard',
      seats: null, play: entry, extras: [T('סשן מגרש אחד לאימון', 'One practice court session')], price: prices[0],
    },
    {
      id: 'train', name: T('משחקים ומתאמנים', 'Play and train'), nights: nights[1], hotel: 'superior',
      seats: null, play: entry,
      extras: [
        T('2 סשנים של מגרש לאימון', '2 practice court sessions'),
        T('חימום עם מאמן לפני כל יום משחקים', 'Coach-led warm-up before each match day'),
        T('ערכת קבוצה', 'Team kit'),
      ],
      price: prices[1], pick: true,
    },
    {
      id: 'camp', name: T('מחנה מלא', 'Full camp'), nights: nights[2], hotel: 'premium',
      seats: null, play: entry,
      extras: [
        T('זמן מגרש לאימון בכל יום', 'Practice court time every day'),
        T('חימום עם מאמן לפני כל יום משחקים', 'Coach-led warm-up before each match day'),
        CLINIC,
        T('ערכת קבוצה', 'Team kit'),
      ],
      price: prices[2],
    },
  ];
}

/** A self-hosted loop for the front tile of the ring; the poster is the event photo. */
const clip = (id: string): Video => ({ kind: 'file', src: `/trips/video/${id}.mp4`, poster: `/trips/photos/events/${id}-960.webp` });

const yt = (id: string, channel: string, he: string, en: string): Highlight => ({ id, start: 0, channel, title: T(he, en) });

const BEIN = 'beIN SPORTS USA';

const raw: PadelEvent[] = [
  {
    id: 'hexagon-cup-madrid-2027', featured: 1,
    name: T('GENERALI Hexagon Cup Madrid', 'GENERALI Hexagon Cup Madrid'),
    series: T('Hexagon World Series · פאדל קבוצתי', 'Hexagon World Series · team padel'),
    modes: ['watch'],
    city: T('מדריד', 'Madrid'), country: T('ספרד', 'Spain'),
    venue: T('Caja Mágica', 'Caja Mágica'),
    lat: 40.37, lon: -3.69,
    date: { status: 'confirmed', start: '2027-01-21', end: '2027-01-24' },
    line: T(
      'פאדל קבוצתי עם הטובים בעולם, גברים ונשים באותה קבוצה. פותחים את העונה ב־Caja Mágica.',
      "Team padel with the world's best, men and women on the same team. The season opens at Caja Mágica.",
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: [
      {
        id: 'weekend', name: T('סופ״ש', 'Weekend'), nights: 3, hotel: 'standard',
        seats: SEATS_2, play: null, extras: [], price: 790,
      },
      {
        id: 'all-days', name: T('כל הימים', 'All four days'), nights: 4, hotel: 'superior',
        seats: T('כרטיסים לכל ארבעת הימים', 'Tickets to all four days'), play: CLUB_SESSION, extras: [DINNER],
        price: 1290, pick: true,
      },
      {
        id: 'watch-play', name: T('צופים ומשחקים', 'Watch and play'), nights: 4, hotel: 'superior',
        seats: SEATS_2,
        play: T('2 סשנים במועדון במדריד וקליניקה עם מאמן מקומי', '2 court sessions at a Madrid club and a clinic with a local coach'),
        extras: [DINNER], price: 1490,
      },
      {
        id: 'courtside', name: T('ליד המגרש', 'Courtside'), nights: 4, hotel: 'premium',
        seats: T('המושבים הכי טובים שיש למכירה, כל ארבעת הימים', 'Best available seats, all four days'),
        play: CLINIC, extras: [DINNER, PRIVATE, LATE], price: 2190,
      },
    ],
    media: { photo: 'hexagon-cup-madrid-2027', alt: T('משחק טניס בלילה ב־Caja Mágica במדריד, יציעים מלאים סביב מגרש חימר מואר', 'A night tennis match at Caja Mágica in Madrid, packed stands around the floodlit clay court'), video: clip('hexagon-cup-madrid-2027') },
    highlights: [
      yt('TvWwNNXJ8MY', 'Hexagon World Series', 'גמר Hexagon Cup 2026, גברים: Advantage נגד Krü Padel, משחק מלא', "Hexagon Cup 2026 men's final: Advantage vs Krü Padel, full match"),
      yt('5WNV7gkWjF8', BEIN, 'Di Nenno/Tello נגד Chingotto/González, תקציר גמר Hexagon Cup 2026', 'Di Nenno/Tello vs Chingotto/González, Hexagon Cup 2026 final highlights'),
    ],
    source: 'https://madridhexagoncup.com/en/', checked: CHECKED,
  },
  {
    id: 'miami-premier-padel-p1-2027', featured: 2,
    name: T('Miami Premier Padel P1', 'Miami Premier Padel P1'),
    series: T('Premier Padel · P1', 'Premier Padel · P1'),
    modes: ['watch'],
    city: T('מיאמי ביץ׳', 'Miami Beach'), country: T('ארה״ב', 'United States'),
    venue: T('Miami Beach Convention Center', 'Miami Beach Convention Center'),
    lat: 25.8, lon: -80.13,
    date: { status: 'confirmed', start: '2027-03-22', end: '2027-03-28' },
    line: T(
      'התחנה היחידה של Premier Padel בארה״ב. פאדל ברמה הכי גבוהה, במיאמי ביץ׳.',
      "Premier Padel's only stop in the US. Top-level padel, in Miami Beach.",
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 5, 5], [1190, 1890, 3290]),
    media: { photo: 'miami-premier-padel-p1-2027', alt: T('חזית הזכוכית הגלית של Miami Beach Convention Center ביום שמשי', 'The wave-shaped glass facade of the Miami Beach Convention Center on a sunny day'), video: clip('miami-premier-padel-p1-2027') },
    highlights: [
      yt('Nf9pBTAM7Mc', BEIN, 'גמר הגברים במיאמי 2026, תקציר', "Miami 2026 men's final highlights"),
      yt('IOgVA_DTuMo', BEIN, 'Brea/Triay נגד Fernández/Araujo, תקציר מיאמי P1 2026', 'Brea/Triay vs Fernández/Araujo, Miami P1 2026 highlights'),
    ],
    source: 'https://www.miamipremierpadel.com/', checked: CHECKED,
  },
  {
    id: 'fip-beyond-singapore-2027',
    name: T('FIP Beyond B3 Singapore', 'FIP Beyond B3 Singapore'),
    series: T('FIP Beyond · סבב חובבים', 'FIP Beyond · amateur tour'),
    modes: ['play'],
    city: T('סינגפור', 'Singapore'), country: T('סינגפור', 'Singapore'),
    venue: T('The Cage Padel Tribe', 'The Cage Padel Tribe'),
    lat: 1.31, lon: 103.81,
    date: { status: 'expected', month: '2027-04' },
    line: T(
      'תחנה בסבב החובבים של ה־FIP. בוחרים קטגוריית גיל ומשחקים על נקודות דירוג.',
      "A stop on the FIP's amateur tour. Pick your age category and play for ranking points.",
    ),
    included: PLAY_INCLUDED, note: NO_FLIGHTS,
    packages: play([3, 4, 5], [990, 1490, 2390], T('הרשמה לטורניר בקטגוריה אחת', 'Tournament entry in one category')),
    media: { photo: 'fip-beyond-singapore-2027', alt: T('Marina Bay Sands, גשר Helix ומוזיאון ArtScience מוארים בלילה מעל מפרץ מרינה בסינגפור', 'Marina Bay Sands, the Helix Bridge and the ArtScience Museum lit up at night over Marina Bay, Singapore'), video: clip('fip-beyond-singapore-2027') },
    highlights: [],
    source: 'https://www.padelfip.com/events/fip-beyond-b3-singapore/', checked: CHECKED,
  },
  {
    id: 'brussels-premier-padel-p2-2027',
    name: T('Lotto Brussels Premier Padel P2 by CBC', 'Lotto Brussels Premier Padel P2 by CBC'),
    series: T('Premier Padel · P2', 'Premier Padel · P2'),
    modes: ['watch'],
    city: T('בריסל', 'Brussels'), country: T('בלגיה', 'Belgium'),
    venue: T('Gare Maritime, Tour & Taxis', 'Gare Maritime, Tour & Taxis'),
    lat: 50.87, lon: 4.35,
    date: { status: 'confirmed', start: '2027-04-18', end: '2027-04-25' },
    line: T(
      'Premier Padel בתוך ה־Gare Maritime, והשנה בהשראת רנה מגריט.',
      'Premier Padel inside the Gare Maritime, with a René Magritte theme this year.',
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([2, 3, 4], [590, 940, 1690]),
    media: { photo: 'brussels-premier-padel-p2-2027', alt: T('האולם הארוך של Gare Maritime בבריסל, קורות ברזל ועץ מתחת לגג זכוכית', 'The long iron and timber hall of Gare Maritime at Tour & Taxis, Brussels, under its glass roof'), video: clip('brussels-premier-padel-p2-2027') },
    highlights: [
      yt('-_f_iiGpvtY', BEIN, 'Coello/Tapia נגד Lebrón/Augsburger, תקציר הגמר בבריסל 2026', 'Coello/Tapia vs Lebrón/Augsburger, Brussels 2026 final highlights'),
      yt('Vs539Ya-sOg', BEIN, 'Brea/Triay נגד Josemaría/González, תקציר הגמר בבריסל 2026', 'Brea/Triay vs Josemaría/González, Brussels 2026 final highlights'),
    ],
    source: 'https://www.brusselspremierpadel.be/', checked: CHECKED,
  },
  {
    id: 'buenos-aires-premier-padel-p1-2027',
    name: T('Buenos Aires Premier Padel P1', 'Buenos Aires Premier Padel P1'),
    series: T('Premier Padel · P1', 'Premier Padel · P1'),
    modes: ['watch'],
    city: T('בואנוס איירס', 'Buenos Aires'), country: T('ארגנטינה', 'Argentina'),
    venue: T('Parque Roca, אצטדיון Mary Terán de Weiss', 'Parque Roca, Mary Terán de Weiss stadium'),
    lat: -34.67, lon: -58.44,
    date: { status: 'expected', month: '2027-05' },
    line: T(
      'פאדל בבית של טאפיה וצ׳ינגוטו. ב־2026 חצאי הגמר כאן שברו שיא קהל עולמי.',
      'Padel in the home country of Tapia and Chingotto. In 2026 the semi-finals here set a world-record crowd.',
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 5, 5], [690, 1090, 1790]),
    media: { photo: 'buenos-aires-premier-padel-p1-2027', alt: T('אצטדיון Mary Terán de Weiss הריק בבואנוס איירס, מושבים בכל צבעי הקשת מתחת לגג פלדה מואר', 'The empty Estadio Mary Terán de Weiss in Buenos Aires, rainbow-coloured seats under a lit steel roof'), video: clip('buenos-aires-premier-padel-p1-2027') },
    highlights: [
      yt('-LV5B_kK_2g', BEIN, 'Coello/Tapia נגד Chingotto/Galán, תקציר הגמר בבואנוס איירס 2026', 'Coello/Tapia vs Chingotto/Galán, Buenos Aires 2026 final highlights'),
      yt('JFGdwhNL9K8', BEIN, 'Triay/Brea נגד Josemaría/González, תקציר הגמר בבואנוס איירס 2026', 'Triay/Brea vs Josemaría/González, Buenos Aires 2026 final highlights'),
    ],
    source: 'https://premierpadel.com/en/tournaments-detail/buenos-aires-p1-2', checked: CHECKED,
  },
  {
    id: 'italy-major-rome-2027',
    name: T('BNL Italy Major Premier Padel', 'BNL Italy Major Premier Padel'),
    series: T('Premier Padel · Major', 'Premier Padel · Major'),
    modes: ['watch'],
    city: T('רומא', 'Rome'), country: T('איטליה', 'Italy'),
    venue: T('Foro Italico', 'Foro Italico'),
    lat: 41.93, lon: 12.46,
    date: { status: 'expected', month: '2027-06' },
    line: T(
      'Major ב־Foro Italico. ב־2026 שוחק כאן משחק הפאדל הארוך אי פעם.',
      'A Major at the Foro Italico. In 2026 it hosted the longest padel match ever played.',
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 4, 4], [790, 1240, 2090]),
    media: { photo: 'italy-major-rome-2027', alt: T('משחק זוגות בטניס על מגרש פייטרנג׳לי ב־Foro Italico ברומא, פסלי שיש מעל יציעים מלאים', "A doubles tennis match on the Pietrangeli court at Rome's Foro Italico, marble statues above full stands"), video: clip('italy-major-rome-2027') },
    highlights: [
      yt('HztKn_gd3iU', BEIN, 'Triay/Brea נגד Sánchez/Ustero, תקציר איטליה 2026', 'Triay/Brea vs Sánchez/Ustero, Italy 2026 highlights'),
    ],
    source: 'https://premierpadel.com/en/tournaments-detail/italy-major-2', checked: CHECKED,
  },
  {
    id: 'fip-euro-padel-cup-final-8-2027', featured: 3,
    name: T('FIP Euro Padel Cup 2027 – Final 8', 'FIP Euro Padel Cup 2027 – Final 8'),
    series: T('FIP Euro Padel Cup · נבחרות', 'FIP Euro Padel Cup · national teams'),
    modes: ['watch'],
    city: T('אמסטרדם', 'Amsterdam'), country: T('הולנד', 'Netherlands'),
    venue: T(
      'AFAS Live באמסטרדם (הגמר), וגם האג וארנהם',
      'AFAS Live, Amsterdam (final), plus The Hague and Arnhem',
    ),
    lat: 52.31, lon: 4.94,
    date: { status: 'confirmed', start: '2027-07-07', end: '2027-07-11' },
    line: T(
      'הנבחרות הכי טובות באירופה, שלוש ערים בהולנד, והגמר באמסטרדם.',
      "Europe's best national teams, three Dutch cities, and the final in Amsterdam.",
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 4, 4], [890, 1390, 2290], T('המושבים הכי טובים שיש למכירה, כל הימים', 'Best available seats, every day')),
    media: { photo: 'fip-euro-padel-cup-final-8-2027', alt: T('החזית הכסופה של AFAS Live באמסטרדם בין ערביים, שרשראות אורות מעל הרחבה', 'The silver facade of AFAS Live in Amsterdam at dusk, string lights over the square in front'), video: clip('fip-euro-padel-cup-final-8-2027') },
    highlights: [
      yt('cSkmuWKyFSk', 'FIP - International Padel Federation', 'ספרד נגד פורטוגל, גמר הגברים ב־FIP Euro Padel Cup 2025, משחק מלא', "Spain vs Portugal, FIP Euro Padel Cup 2025 men's final, full match"),
    ],
    source: 'https://europadel2027.com/', checked: CHECKED,
  },
  {
    id: 'paris-major-2027',
    name: T('Alpine Paris Major Premier Padel', 'Alpine Paris Major Premier Padel'),
    series: T('Premier Padel · Major', 'Premier Padel · Major'),
    modes: ['watch'],
    city: T('פריז', 'Paris'), country: T('צרפת', 'France'),
    venue: T('Stade Roland-Garros', 'Stade Roland-Garros'),
    lat: 48.85, lon: 2.25,
    date: { status: 'expected', month: '2027-09' },
    line: T(
      'פאדל ברולאן גארוס, עם סשנים של ערב על מגרש פיליפ שאטרייה.',
      'Padel at Roland-Garros, with evening sessions on Court Philippe-Chatrier.',
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 4, 4], [890, 1440, 2390]),
    media: { photo: 'paris-major-2027', alt: T('מגרש פיליפ שאטרייה ברולאן גארוס מתחת לגג סגור, שחקנים על החימר האדום', 'Court Philippe-Chatrier at Roland-Garros under its closed roof, players on the red clay'), video: clip('paris-major-2027') },
    highlights: [
      yt('red1d_UshRc', BEIN, 'גמר הגברים בפריז Major 2026, תקציר', "Paris Major 2026 men's final highlights"),
      yt('1JKCCABfo3I', BEIN, 'גמר הנשים בפריז Major 2026, תקציר', "Paris Major 2026 women's final highlights"),
    ],
    source: 'https://tickets.parispadelmajor.com/en', checked: CHECKED,
  },
  {
    id: 'cicp-international-cup-padel-clubs-2027',
    name: T('International Cup of Padel Clubs', 'International Cup of Padel Clubs'),
    series: T('CICP · גביע מועדונים לחובבים', 'CICP · amateur club cup'),
    modes: ['play'],
    city: T('מלאגה', 'Málaga'), country: T('ספרד', 'Spain'),
    venue: T('Club Manantiales, אלאורין דה לה טורה', 'Club Manantiales, Alhaurín de la Torre'),
    lat: 36.66, lon: -4.55,
    date: { status: 'confirmed', start: '2027-10-07', end: '2027-10-10' },
    line: T(
      'מביאים את החבר׳ה: גביע מועדונים בינלאומי, לפחות חמישה משחקים לכל זוג.',
      'Bring your crew: an international club cup with at least five matches per pair.',
    ),
    included: PLAY_INCLUDED, note: NO_FLIGHTS,
    packages: play([3, 4, 4], [890, 1190, 1790], T('מקום בקבוצה של שישה שחקנים (2 זוגות גברים וזוג נשים)', 'A place on a six-player team (2 men’s pairs and 1 women’s pair)')),
    media: { photo: 'cicp-international-cup-padel-clubs-2027', alt: T('אלאורין דה לה טורה ליד מלאגה בין ערביים, בתים לבנים מתחת להרים עטופי עננים', 'Alhaurín de la Torre near Málaga at dusk, white houses below cloud-capped mountains'), video: clip('cicp-international-cup-padel-clubs-2027') },
    highlights: [],
    source: 'https://europadelcup.com/language/en/', checked: CHECKED,
  },
  {
    id: 'hexagon-abu-dhabi-2027', featured: 4,
    name: T('Hexagon World Series Abu Dhabi', 'Hexagon World Series Abu Dhabi'),
    series: T('Hexagon World Series · פאדל קבוצתי', 'Hexagon World Series · team padel'),
    modes: ['watch'],
    city: T('אבו דאבי', 'Abu Dhabi'), country: T('איחוד האמירויות', 'United Arab Emirates'),
    venue: T('המקום עוד לא פורסם', 'Venue not yet announced'),
    lat: 24.45, lon: 54.38,
    date: { status: 'confirmed', start: '2027-10-21', end: '2027-10-24' },
    line: T(
      'הגמר של העונה הראשונה ב־Hexagon World Series. כאן מכתירים את קבוצת האלופה.',
      'The finale of the first Hexagon World Series season. The champion team is crowned here.',
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([3, 4, 4], [1090, 1590, 2690], T('המושבים הכי טובים שיש למכירה, כל ארבעת הימים', 'Best available seats, all four days')),
    media: { photo: 'hexagon-abu-dhabi-2027', alt: T('אבו דאבי בלילה: הכיפות של ארמון האמירויות מול מגדלי איתיחאד, וירח מלא מעליהם', 'Abu Dhabi at night: the domes of Emirates Palace in front of the Etihad Towers, a full moon above'), video: clip('hexagon-abu-dhabi-2027') },
    highlights: [
      yt('YRrtX7QCvmQ', 'Hexagon World Series', 'גמר Hexagon Cup 2026 במדריד, נשים: Advantage נגד Krü Padel, משחק מלא', "Hexagon Cup 2026 (Madrid) women's final: Advantage vs Krü Padel, full match"),
    ],
    source: 'https://www.hexagonworldseries.com/calendar', checked: CHECKED,
  },
  {
    id: 'fip-beyond-dubai-2027',
    name: T('FIP Beyond B2 DAMAC Dubai', 'FIP Beyond B2 DAMAC Dubai'),
    series: T('FIP Beyond · סבב חובבים', 'FIP Beyond · amateur tour'),
    modes: ['play'],
    city: T('דובאי', 'Dubai'), country: T('איחוד האמירויות', 'United Arab Emirates'),
    venue: T('Padel Park Dubai, אל סופוח', 'Padel Park Dubai, Al Sufouh'),
    lat: 25.1, lon: 55.16,
    date: { status: 'expected', month: '2027-11' },
    line: T(
      'סבב החובבים של ה־FIP בדובאי, תמיד עם קטגוריות 40 פלוס ו־50 פלוס.',
      "The FIP's amateur tour in Dubai, always with +40 and +50 categories.",
    ),
    included: PLAY_INCLUDED, note: NO_FLIGHTS,
    packages: play([3, 4, 4], [790, 1190, 1890], T('הרשמה לטורניר בקטגוריה אחת', 'Tournament entry in one category')),
    media: { photo: 'fip-beyond-dubai-2027', alt: T('קו הרקיע של דובאי בשעה הכחולה עם הבורג׳ ח׳ליפה, האורות משתקפים במים שקטים', 'The Dubai skyline at blue hour with the Burj Khalifa, its lights reflected in calm water'), video: clip('fip-beyond-dubai-2027') },
    highlights: [],
    source: 'https://www.padelfip.com/events/fip-beyond-b2-dubai/', checked: CHECKED,
  },
  {
    id: 'mexico-major-acapulco-2027',
    name: T('GNP Mexico Major Premier Padel', 'GNP Mexico Major Premier Padel'),
    series: T('Premier Padel · Major', 'Premier Padel · Major'),
    modes: ['watch'],
    city: T('אקפולקו', 'Acapulco'), country: T('מקסיקו', 'Mexico'),
    venue: T('Arena GNP Seguros', 'Arena GNP Seguros'),
    lat: 16.8, lon: -99.82,
    date: { status: 'expected', month: '2027-11' },
    line: T(
      'ה־Major האחרון של השנה, באוויר הפתוח בזירת הטניס של אקפולקו.',
      "The year's last Major, outdoors in Acapulco's tennis arena.",
    ),
    included: WATCH_INCLUDED, note: NO_FLIGHTS,
    packages: watch([4, 5, 6], [1190, 1690, 2590]),
    media: { photo: 'mexico-major-acapulco-2027', alt: T('מפרץ אקפולקו בלילה, מגדלי מלונות מוארים לאורך החוף המתעקל מתחת להרים כהים', 'Acapulco Bay at night, bright hotel towers along the curving beach below dark hills'), video: clip('mexico-major-acapulco-2027') },
    highlights: [
      yt('63wsmljYYQs', BEIN, 'Tapia/Coello נגד Jofre/Esbrí, תקציר מקסיקו Major 2026', 'Tapia/Coello vs Jofre/Esbrí, Mexico Major 2026 highlights'),
      yt('Tw2FLIP-8Gc', 'beIN SPORTS Asia', 'Coello/Tapia נגד Esbrí/Jofre, תקציר גמר הגברים במקסיקו Major', "Coello/Tapia vs Esbrí/Jofre, Mexico Major men's final highlights"),
    ],
    source: 'https://premierpadel.com/en/tournaments-detail/mexico-major', checked: CHECKED,
  },
];

/** Sort key: confirmed start date, or the 15th of the expected month. */
const sortKey = (e: PadelEvent) => (e.date.status === 'confirmed' ? e.date.start : `${e.date.month}-15`);

export const events: PadelEvent[] = [...raw].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

export const featured: PadelEvent[] = events
  .filter((e) => e.featured !== undefined)
  .sort((a, b) => (a.featured ?? 0) - (b.featured ?? 0));

/** Ids of the featured events in scroll-flight order. */
export const FEATURED: string[] = featured.map((e) => e.id);

// Helpers

const LOCALE: Record<Lang, string> = { he: 'he-IL', en: 'en-US' };
/** `formatRange` is ES2021; rally-web's TypeScript lib predates it (every supported browser has it). */
type RangeFormat = Intl.DateTimeFormat & { formatRange(start: Date, end: Date): string };
const dateFormat = (lang: Lang, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[lang], options) as RangeFormat;
const utc = (ymd: string) => new Date(`${ymd.length === 7 ? `${ymd}-15` : ymd}T00:00:00Z`);

/** The dates, or the expected month with no label: "Jan 21 – 24, 2027" / "21–24 בינו׳ 2027", or "March 2027" / "מרץ 2027". */
/** In Hebrew a digit range ("21–24") reads backwards unless isolated as LTR (rally-wiki: crm-rtl-time-range-bidi). */
const LRI = '\u2066';
const PDI = '\u2069';
function isolateRanges(text: string, lang: Lang): string {
  return lang === 'he' ? text.replace(/\d+\s*[–-]\s*\d+/g, (m) => LRI + m + PDI) : text;
}

export function dateText(e: PadelEvent, lang: Lang): string {
  return isolateRanges(dateTextRaw(e, lang), lang);
}

function dateTextRaw(e: PadelEvent, lang: Lang): string {
  const d = e.date;
  if (d.status === 'confirmed') {
    return dateFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
      .formatRange(utc(d.start), utc(d.end));
  }
  return new Intl.DateTimeFormat(LOCALE[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(d.month));
}

/** "Jan 21 – 24" / "21–24 בינו׳", or "Mar · expected" / "מרץ · צפוי". */
export function shortWhen(e: PadelEvent, lang: Lang, expected: string): string {
  const d = e.date;
  if (d.status === 'confirmed') {
    return isolateRanges(
      dateFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(utc(d.start), utc(d.end)),
      lang,
    );
  }
  const m = new Intl.DateTimeFormat(LOCALE[lang], { month: 'short', timeZone: 'UTC' }).format(utc(d.month));
  return `${m} · ${expected}`;
}

/** EUR, no decimals, symbol first with no space as everywhere in Rally ("₪120"): "€1,190" in both languages,
 *  isolated LTR inside Hebrew. */
export function formatPrice(n: number, lang: Lang): string {
  const text = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
  return lang === 'he' ? LRI + text + PDI : text;
}

/** Lowest package price, EUR per person. */
export function fromPrice(e: PadelEvent): number {
  return Math.min(...e.packages.map((p) => p.price));
}

/** "4 packages · from €1,190" / "4 חבילות · החל מ־€1,190": `label` is the translated `trips.summary` with count and price. */
export function summary(e: PadelEvent, lang: Lang, label: (count: number, price: string) => string): string {
  return label(e.packages.length, formatPrice(fromPrice(e), lang));
}

/** Month of the event start (or expected month), 1–12. */
export function month(e: PadelEvent): number {
  return Number((e.date.status === 'confirmed' ? e.date.start : e.date.month).slice(5, 7));
}

export function season(e: PadelEvent): 'q1' | 'q2' | 'q3' | 'q4' {
  return `q${Math.ceil(month(e) / 3)}` as 'q1' | 'q2' | 'q3' | 'q4';
}
