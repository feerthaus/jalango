import type { Msg } from '@/lib/i18n';

/**
 * Seasonal guides (/cuti-sekolah, /banjir): plain articles for search engines
 * and Facebook groups, describing what JalanGo really does today. One source
 * for the page and for the static HTML written at build time.
 */

export type GuideSlug = 'cuti-sekolah' | 'banjir';

export interface GuideSection {
  heading: Msg;
  paragraphs?: Msg[];
  points?: Msg[];
}

export interface GuideLink {
  label: Msg;
  href: string;
}

export interface Guide {
  slug: GuideSlug;
  path: `/${GuideSlug}`;
  /** h1 */
  title: Msg;
  intro: Msg;
  sections: GuideSection[];
  /** highlighted box (safety first) */
  callout?: { heading: Msg; points: Msg[]; links: GuideLink[] };
  /** where the "Buka peta" button sends people */
  cta: Msg;
}

export const GUIDES: Record<GuideSlug, Guide> = {
  'cuti-sekolah': {
    slug: 'cuti-sekolah',
    path: '/cuti-sekolah',
    title: { ms: 'Panduan memandu cuti sekolah & balik kampung', en: 'School holiday & balik kampung driving guide' },
    intro: {
      ms: 'Cuti sekolah bermakna lebuh raya sesak, R&R penuh dan perjalanan yang lebih panjang. Panduan ini menunjukkan cara JalanGo membantu anda merancang, memandu dengan selamat dan sampai dengan tenang. JalanGo percuma dan dibuka terus di pelayar telefon, tanpa perlu muat turun dari kedai aplikasi.',
      en: 'School holidays mean jammed highways, full R&R stops and longer trips. This guide shows how JalanGo helps you plan, drive safely and arrive calmly. JalanGo is free and opens right in your phone browser, no app store download needed.',
    },
    sections: [
      {
        heading: { ms: 'Sebelum bertolak: bandingkan laluan', en: 'Before you leave: compare routes' },
        points: [
          { ms: 'Cari destinasi dan JalanGo tunjuk beberapa pilihan laluan, yang paling cepat di atas, dengan trafik semasa.', en: 'Search for your destination and JalanGo shows several route options, the fastest on top, with live traffic.' },
          { ms: 'Setiap pilihan menunjukkan beza masa dan anggaran jimat tol, contohnya "+6 min · jimat tol ~RM8".', en: 'Each option shows the time difference and estimated toll savings, e.g. "+6 min · save ~RM8 in tolls".' },
          { ms: 'Tekan "Elak tol" atau "Elak lebuh raya" jika mahu jalan lama. Pilihan ini diingat untuk perjalanan seterusnya.', en: 'Tap "Avoid tolls" or "Avoid highways" for the old roads. Your choice is remembered for the next trip.' },
          { ms: 'Laluan komuniti: laluan alternatif jarak jauh yang dikongsi pemandu lain untuk elak jem, contohnya ke Kelantan melalui Gua Musang.', en: 'Community routes: long-distance alternatives shared by other drivers to beat the jam, e.g. to Kelantan via Gua Musang.' },
        ],
      },
      {
        heading: { ms: 'Semak risiko laluan', en: 'Check the route risk' },
        paragraphs: [
          {
            ms: 'Kad "Risiko laluan" di atas pilihan laluan meringkaskan amaran yang diketahui sepanjang perjalanan: amaran cuaca MetMalaysia untuk negeri yang dilalui, laporan komuniti yang masih aktif, kawasan kerap kemalangan daripada sumber awam dan kamera AWAS. Tekan kad itu untuk senarai penuh dan sumbernya. Anda juga boleh kongsi amaran kawasan sebagai gambar kepada keluarga.',
            en: 'The "Route risk" card above the route options sums up known warnings along the way: MetMalaysia weather warnings for the states you pass, active community reports, accident black spots from public sources and AWAS cameras. Tap it for the full list and sources. You can also share an area warning as an image with your family.',
          },
        ],
      },
      {
        heading: { ms: 'Semasa memandu', en: 'On the road' },
        points: [
          { ms: 'Panduan suara dalam Bahasa Melayu, termasuk lorong yang betul di persimpangan dan exit.', en: 'Voice guidance in Malay (or English), including the right lane at junctions and exits.' },
          { ms: 'Amaran suara bila menghampiri kemalangan, polis, sekatan jalan raya (SJR), jalan ditutup, banjir atau kamera AWAS yang dilaporkan pemandu lain.', en: 'Voice alerts as you approach accidents, police, roadblocks (SJR), road closures, floods or AWAS cameras reported by other drivers.' },
          { ms: 'Lapor polis, SJR, kemalangan atau bahaya dengan beberapa tekanan sahaja, dan sahkan laporan orang lain ("masih ada / dah tiada"). Laporan polis dan SJR tamat selepas 2 jam supaya sentiasa terkini.', en: 'Report police, roadblocks, accidents or hazards in a few taps, and confirm other people’s reports ("still there / cleared"). Police and roadblock reports expire after 2 hours so they stay current.' },
          { ms: '"Sepanjang laluan": stesen minyak, R&R, kedai makan dan kedai serbaneka dekat laluan anda, dengan butang Singgah.', en: '"Along the route": petrol stations, R&R stops, food and convenience stores near your route, with a Stop button.' },
        ],
      },
      {
        heading: { ms: 'Konvoi dan keluarga', en: 'Convoys and family' },
        points: [
          { ms: 'Konvoi: semua kereta nampak kedudukan satu sama lain di peta, dengan mesej pantas yang selamat semasa memandu (⛽ Singgah minyak, 🚻 Singgah R&R, ✋ Tunggu saya).', en: 'Convoy: every car sees the others on the map, with quick messages that are safe while driving (⛽ Fuel stop, 🚻 R&R stop, ✋ Wait for me).' },
          { ms: 'Kongsi lokasi live: keluarga di kampung boleh lihat anda di mana dan anggaran sampai, tanpa perlu app, dan dapat amaran bila anda dah sampai.', en: 'Live location: family back home can see where you are and your ETA without installing anything, and get an alert when you arrive.' },
          { ms: 'Simpan laluan: balik nanti ikut jalan yang sama dengan "Balik jalan sama".', en: 'Saved routes: come back the same way with "Back same way".' },
        ],
      },
      {
        heading: { ms: 'Tip keselamatan', en: 'Safety tips' },
        points: [
          { ms: 'Berehat setiap 2 jam. Mengantuk sama bahayanya dengan memandu laju.', en: 'Rest every 2 hours. Drowsiness is as dangerous as speeding.' },
          { ms: 'Tetapkan destinasi sebelum bergerak dan biar penumpang yang guna telefon.', en: 'Set the destination before moving and let a passenger handle the phone.' },
          { ms: 'Semak tayar, minyak enjin dan air radiator sebelum perjalanan jauh.', en: 'Check tyres, engine oil and coolant before a long trip.' },
          { ms: 'Laporan dalam JalanGo datang daripada pengguna dan belum disahkan pihak berkuasa. Sentiasa ikut papan tanda, polis dan keadaan sebenar jalan.', en: 'Reports in JalanGo come from users and are not verified by the authorities. Always follow road signs, the police and real road conditions.' },
        ],
      },
    ],
    cta: { ms: 'Rancang perjalanan sekarang', en: 'Plan your trip now' },
  },
  banjir: {
    slug: 'banjir',
    path: '/banjir',
    title: { ms: 'Musim banjir: cara elak jalan banjir dengan JalanGo', en: 'Flood season: avoiding flooded roads with JalanGo' },
    intro: {
      ms: 'Bila hujan lebat, jalan yang biasa dilalui boleh dinaiki air dalam masa singkat. JalanGo mengumpul laporan banjir daripada pemandu lain, menunjukkan sama ada kereta masih boleh lalu, dan mengira laluan yang mengelak tempat yang dilaporkan tak boleh lalu.',
      en: 'In heavy rain, roads you use every day can flood quickly. JalanGo collects flood reports from other drivers, shows whether cars can still pass, and plans routes that avoid spots reported as impassable.',
    },
    sections: [
      {
        heading: { ms: 'Laporan banjir: boleh lalu atau tidak', en: 'Flood reports: passable or not' },
        paragraphs: [
          {
            ms: 'Setiap laporan banjir menyatakan sama ada kereta "boleh lalu, perlahan" atau "tak boleh lalu". Pemandu lain boleh sahkan "masih ada" atau "dah surut", dan laporan tamat sendiri selepas 12 jam supaya peta tidak penuh dengan maklumat lama.',
            en: 'Every flood report says whether cars "can pass, slowly" or it is "impassable". Other drivers can confirm "still there" or "receded", and reports expire on their own after 12 hours so the map doesn’t fill up with old information.',
          },
        ],
      },
      {
        heading: { ms: 'Laluan yang mengelak banjir', en: 'Routes that avoid floods' },
        paragraphs: [
          {
            ms: 'Bila anda mencari laluan, JalanGo mengambil laporan "tak boleh lalu" yang aktif berhampiran perjalanan anda dan meminta laluan yang mengelak tempat itu. Panel laluan memberitahu berapa kawasan banjir yang dielak. Jika tiada jalan lain, JalanGo tetap tunjuk laluan dan amaran supaya anda boleh buat keputusan.',
            en: 'When you look for a route, JalanGo takes active "impassable" reports near your trip and asks for a route that avoids them. The route panel tells you how many flooded spots were avoided. If there is no other way, JalanGo still shows the route and the warning so you can decide.',
          },
        ],
      },
      {
        heading: { ms: 'Amaran cuaca MetMalaysia', en: 'MetMalaysia weather warnings' },
        paragraphs: [
          {
            ms: 'Amaran ribut petir dan hujan lebat daripada MetMalaysia dipaparkan di peta untuk negeri anda, dan dalam kad "Risiko laluan" untuk semua negeri yang dilalui.',
            en: 'MetMalaysia thunderstorm and heavy rain warnings are shown on the map for your state, and in the "Route risk" card for every state you pass.',
          },
        ],
      },
      {
        heading: { ms: 'Cara membantu orang lain', en: 'How to help others' },
        points: [
          { ms: 'Nampak jalan banjir? Tekan Lapor → Banjir, pilih "Boleh lalu, perlahan" atau "Tak boleh lalu". Hanya lapor bila selamat (berhenti dulu, atau minta penumpang).', en: 'See a flooded road? Tap Report → Flood and choose "Can pass, slowly" or "Impassable". Only report when it’s safe (stop first, or ask a passenger).' },
          { ms: 'Lalu di tempat yang dilaporkan? Sahkan "masih ada" atau "dah surut" supaya maklumat kekal tepat.', en: 'Passing a reported spot? Confirm "still there" or "receded" so the information stays accurate.' },
          { ms: 'Kongsi amaran sebagai gambar ke WhatsApp atau Facebook keluarga dan kumpulan taman anda. Gambar itu ada pautan terus ke lokasi di JalanGo.', en: 'Share the warning as an image to your family WhatsApp or neighbourhood Facebook group. The image links straight to the spot on JalanGo.' },
        ],
      },
    ],
    callout: {
      heading: { ms: 'Keselamatan dahulu', en: 'Safety first' },
      points: [
        { ms: 'Jangan redah air banjir. Air setinggi 30 cm yang mengalir boleh menghanyutkan kereta.', en: 'Don’t drive through floodwater. 30 cm of moving water can sweep a car away.' },
        { ms: 'Laporan JalanGo ialah maklumat komuniti, bukan amaran rasmi. Ikut arahan pihak berkuasa dan semak sumber rasmi.', en: 'JalanGo reports are community information, not official warnings. Follow the authorities and check official sources.' },
        { ms: 'Kecemasan: hubungi 999.', en: 'Emergency: call 999.' },
      ],
      links: [
        { label: { ms: 'Public InfoBanjir (JPS): paras air dan hujan', en: 'Public InfoBanjir (JPS): water levels and rain' }, href: 'https://publicinfobanjir.water.gov.my/' },
        { label: { ms: 'MetMalaysia: amaran cuaca', en: 'MetMalaysia: weather warnings' }, href: 'https://www.met.gov.my/' },
      ],
    },
    cta: { ms: 'Lihat peta dan laporan banjir', en: 'See the map and flood reports' },
  },
};

export const GUIDE_LIST: Guide[] = [GUIDES['cuti-sekolah'], GUIDES.banjir];
