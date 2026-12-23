# Fungsi JalanGo

Senarai fungsi yang ada dalam JalanGo: apa ia buat, cara guna, dan di mana kodnya.
Kemas kini fail ini dalam PR yang sama setiap kali fungsi baru ditambah atau diubah (lihat `AGENTS.md`).

---

## Peta 2D / 3D

- **Butang 2D/3D** di lajur kawalan kanan peta (dan dalam paparan memandu). Butang tunjuk mod semasa; **3D** berwarna hijau. Pilihan diingat pada telefon. Lalai: **2D**.
- **2D (standard):** sama seperti sebelum ini. Melayari peta: rata, menghala utara. Memandu: kamera condong 50° mengikut arah perjalanan.
- **3D:** kamera condong **55°** dan **bangunan 3D** (zoom 14 ke atas). Bila bertukar ke 3D, arah semasa dikekalkan; semasa memandu, arah ikut perjalanan. Bertukar ke 2D: kembali rata dan menghala utara (semasa memandu: kamera memandu biasa).
- Kamera hanya bergerak **sekali** bila mod ditukar; ia tidak melawan pengguna yang memutar atau menyengetkan peta sendiri.
- **Bangunan:** dikesan semasa app berjalan ikut gaya peta. Gaya Mapbox Navigation (sekarang) → satu lapisan `fill-extrusion` daripada data bangunan Mapbox Streets, di bawah laluan dan label supaya laluan sentiasa kelihatan. Gaya berasaskan Mapbox Standard → `setConfigProperty('basemap','show3dObjects')`. Peta demo (tiada token Mapbox) → condong sahaja, tiada bangunan.
- Tiada panggilan API tambahan: bangunan datang daripada jubin peta yang sama.
- Telefon pendek (tinggi ≤ 620px, cth. iPhone SE): butang tema gelap/cerah di peta disembunyikan supaya tidak bertindih; tema masih di Profil.

## Panduan lorong 3D

**Apa:** bila simpang tinggal kurang 800 m, banner navigasi memaparkan jalan di depan dalam 3D.
- Lorong yang patut diguna menyala **hijau**, dan anak panahnya dicat atas jalan.
- Lorong lain dipaparkan kelabu.
- Garisan lorong bergerak ke arah pemandu, supaya nampak seperti sedang memandu.

| Jarak ke simpang | Paparan |
|---|---|
| Lebih 2 km | Tiada panduan lorong |
| 800 m – 2 km | Jalur anak panah lorong (rata) |
| Kurang 800 m | **Pandangan lorong 3D** |

**Bila ia keluar:** hanya di simpang yang data laluannya ada maklumat lorong (sekurang-kurangnya 2 lorong, dan satu yang sah). Ini kebanyakannya lebuh raya dan jalan utama. Di jalan kecil, banner biasa sahaja dipaparkan.

**Sumber data:** maklumat lorong (`intersections.lanes`) yang memang datang bersama laluan Mapbox Directions. **Tiada panggilan API tambahan dan tiada kos.**

**Had:**
- Ia lukisan jalan, bukan gambar simpang sebenar. Gambar simpang sebenar ("junction view") perlukan data berlesen.
- Animasi garisan dimatikan jika telefon ditetapkan untuk kurangkan gerakan (*reduce motion*).

**Kod:**
- `web/src/components/navigation/LaneView3D.tsx`: jalan SVG, dengan perspektif CSS `rotateX`.
- `web/src/utils/laneArrows.ts`: bentuk anak panah setiap jenis lorong (lurus, condong, belok, tajam, U-turn). Lorong kiri ialah cermin lorong kanan.
- `web/src/components/navigation/LaneGuide.tsx`: jalur rata dan `hasLanes()`.
- `web/src/components/navigation/NavigationHud.tsx`: memilih antara jalur rata dan 3D mengikut jarak.
- Ujian: `web/src/utils/laneArrows.test.ts`.

**Semakan lorong vs belokan (Nov 2026, maklum balas pengguna):** kadang-kadang data lorong Mapbox tak sepadan dengan belokan. Contohnya, "Belok kiri ke Jalan P. Ramlee" dari Jalan Sultan Ismail tandakan lorong **lurus** sebagai lorong yang betul. Sekarang, jika tiada satu pun lorong yang sah menghala ke arah belokan, panduan lorong tak dipaparkan langsung (jalur, 3D, ayat dan suara). Tiada panduan lebih baik daripada panduan yang salah. Lorong lurus masih dikira betul untuk belokan condong, simpang (*fork*) dan susur. Kod: `usableLanes()` dalam `web/src/utils/laneSentence.ts`.

## Panduan belokan yang mudah dilihat

Untuk pemandu yang tak sempat membaca skrin (maklum balas pengguna, Nov 2026):

- **Anak panah atas jalan:** bila belokan seterusnya tinggal kurang 600 m, anak panah putih dilukis di atas peta, terus pada laluan melalui simpang itu (35 m sebelum hingga 25 m selepas, lebih panjang di lebuh raya), seperti cat anak panah di jalan. Ia keluar di **semua jalan**, termasuk jalan kecil dan simpang taman, kerana ia dilukis daripada garisan laluan sendiri, bukan data lorong. Tiada untuk "terus lurus".
- **Arahan ringkas:** banner kini hanya memaparkan jarak, tindakan pendek ("Belok kiri", "Bulatan: keluar ke-2", "Ikut kanan", "Keluar kiri") dan nama jalan pada baris berasingan. Ayat penuh masih ada dalam senarai langkah dan suara. Baris "Kemudian" pun diringkaskan.
- **Zum dekat simpang:** di jalan biasa (bukan lebuh raya), bawah ~60 km/j, kamera zum masuk (16.5 → 17.5) dalam 150 m terakhir sebelum belokan. Selepas belokan, ia zum keluar semula. Simpang kecil yang rapat jadi lebih mudah dibezakan.

**Kod:** `web/src/components/map/ManeuverArrow.tsx`, `routeSegment()` dalam `web/src/utils/routeProgress.ts`, `web/src/utils/turnFocus.ts` (`isRealTurn`, `cameraZoom`), `shortInstruction()` dan `maneuverTarget()` dalam `web/src/utils/voiceInstructions.ts`, `web/src/components/map/NavigationCamera.tsx`. Ujian: `turnFocus.test.ts`, `routeProgress.test.ts`, `voiceInstructions.test.ts`, `laneSentence.test.ts`.

## Lampu isyarat di laluan

Maklum balas pengguna pertama (Nov 2026): tunjuk di mana ada lampu isyarat supaya pemandu tahu simpang mana untuk belok.
- **Ikon lampu isyarat** di atas peta, pada setiap lampu isyarat di laluan yang dipilih. Ia hanya keluar bila peta dizum ke paras jalan (zum 13.5 ke atas), supaya paparan keseluruhan tak sesak.
- **Banner:** bila belokan seterusnya berada di lampu isyarat, tanda kuning "🚦 Di lampu isyarat" dipaparkan bawah "Belok kiri".
- **Ayat dan suara:** "Dalam 300 meter, di lampu isyarat, belok kanan ke Jalan Ampang". Ini hanya untuk belokan biasa, bukan bulatan, susur atau simpang (*fork*).

**Sumber data:** `intersections[].traffic_signal` daripada Mapbox Directions, yang memang datang bersama laluan. **Tiada panggilan atau kos tambahan.** Lampu isyarat hanya dipaparkan di tempat yang ada data. Kalau ikon tiada, itu tak bermakna tiada lampu di situ. Satu simpang yang ada beberapa titik dalam lingkungan 25 m dikira sebagai satu lampu. Lampu dalam lingkungan 35 m dari titik belokan dikira berada di simpang itu, kerana Mapbox selalu meletakkan lampu pada nod garisan berhenti atau jalan sebelah, bukan pada titik belokan.

**Kod:** `server/src/services/directions.ts` (`signals`, `atSignal`), `web/src/components/map/TrafficSignalLayer.tsx`, `web/src/components/navigation/TrafficLightIcon.tsx`, `turnAtSignal()` dalam `web/src/utils/voiceInstructions.ts`. Ujian: `directions.test.ts`, `voiceInstructions.test.ts`.

## Butiran perjalanan (bar bawah boleh ditarik ke atas)

Seperti Waze (permintaan pemilik, Nov 2026): semasa memandu, **tarik bar bawah ke atas** (atau tekan masa / pemegang) untuk melihat seluruh perjalanan:
- **Tiba** (jam besar, hijau jade) dengan baki masa dan jarak di kanan.
- Kad laluan gaya JalanGo: destinasi, "melalui" jalan utama, cip yang sama seperti pilihan laluan (tol, lebuh raya, laporan di depan), dan jalur laluan.
- **Jalur laluan:** satu garisan dari anda ke destinasi. Kesesakan diwarnakan (oren/merah), laporan komuniti (polis, kemalangan, bahaya…) dan plaza tol diletakkan di tempatnya. Ikon yang terlalu rapat digabung dengan lencana "+n". Laporan dimuatkan dalam lingkungan ~25 km dari pemandu.
- **Singgah di laluan:** cip kategori yang sama seperti "Sepanjang laluan" (Minyak, Makan, R&R, Kedai serbaneka, Kafe, Lagi), dalam **warna pastel**: latar lembut dalam warna kategori, dengan teks yang lebih gelap supaya mudah dibaca (lebih cerah dalam mod gelap). Butang Kongsi (jade), Seluruh laluan (biru langit), Tamat (merah lembut) dan Teruskan (jade) pun pastel.
- **Kongsi** (lokasi live) dan **Seluruh laluan** (peta zum keluar menunjukkan baki laluan; tekan "Tengah" untuk kembali ke paparan memandu).
- Bila dibuka, bar bawah menjadi **Tamat** dan **Teruskan**. Untuk tutup, **tarik ke bawah** (dari pemegang, dari bar, atau dari isi sheet bila ia di paling atas), tekan pemegang (ada anak panah ↓), atau tekan Teruskan. Gerakan dikesan dengan *touch events*, supaya browser telefon tak membatalkannya bila ia menyangka jari sedang menatal.

**Kod:** `web/src/components/navigation/TripSheet.tsx`, `web/src/utils/routeStrip.ts` (`routeStrip`, `clusterMarkers`). Ujian: `routeStrip.test.ts`.

---

## Marketplace: kedai makan (restoran, warung, gerai)

- **Daftar:** Bisnes saya → **Kedai makan**. Dokumen wajib: **IC** dan **gambar premis**. Pilihan: SSM, lesen PBT, sijil pengendali makanan, **sijil Halal JAKIM/JAIN**.
- **Listing kedai:** jenis (restoran, warung, gerai, kafe, food truck), waktu buka & tutup (boleh lepas tengah malam, cth. gerai malam 6 ptg–2 pg), hari cuti, servis (makan di kedai, tapau, hantar), status halal, menu ringkas (hingga 25 hidangan dengan harga), anggaran harga seorang, lokasi tepat dan hingga 12 gambar. Tiada kalendar kekosongan.
- **Halal:** "Halal JAKIM" hanya boleh dipilih dan dipaparkan selepas admin menyemak sijil (Admin → Operator → **Sahkan Halal JAKIM**; boleh ditarik balik). Tanpa sijil: "Pemilik Muslim" atau "Tiada daging babi" sahaja.
- **Untuk pengguna:**
  - **Teroka → Makan:** kedai disemak JalanGo dalam 80 km dahulu, kemudian kedai dari data peta (belum disemak).
  - **Halaman kedai (`/sewa/:id`):** "Buka sekarang / Tutup sekarang" (waktu Malaysia), waktu buka, hari cuti, servis, lencana halal, menu & harga, butang WhatsApp ("Nak tanya / tempah"), telefon dan arah.
  - **Ada laluan, sebelum mula:** panel laluan menunjukkan **"n kedai makan disemak JalanGo sepanjang laluan"** (dalam 3 km dari laluan). Tekan untuk senarai.
  - **Sepanjang laluan (Makan):** bahagian **"Kedai disemak JalanGo"** di atas, dengan jenis, buka/tutup dan harga, butang Singgah.
  - **Semasa memandu:** kedai hanya muncul jika pengguna sendiri membuka senarai "Sepanjang laluan". Tiada popup.
- Halaman `/sewa` kini **"Sewa & Makan"** dengan tapisan **Makan**.

## Marketplace Fasa 1b: Sewa (untuk pengguna)

- **Pintu masuk:** kad **"Sewa kereta & homestay"** di atas halaman Teroka, atau terus ke `/sewa`.
- **Berhampiran (Teroka):** butang **Homestay** dan **Kereta sewa**. Listing JalanGo yang disemak dalam 80 km dipaparkan dahulu (kotak "Disemak JalanGo", maksimum 5, pautan ke halaman listing). Di bawahnya, tempat dari data peta Mapbox yang **belum disemak JalanGo**. Homestay dicari ikut nama dalam ~25 km (dilebarkan ke 80 km jika kurang 3 hasil); kereta sewa ikut kategori Mapbox `car_rental`, kemudian teks "kereta sewa" jika kosong. Jika Mapbox menemui kurang 5 yang bernama, **OpenStreetMap** (Photon) melengkapkan senarai: homestay ikut tag `tourism=guest_house/chalet/apartment/hostel`, kereta sewa ikut `amenity=car_rental`, dalam 80 km, terdekat dahulu (data OSM di luar bandar masih sedikit). Label "© penyumbang OpenStreetMap". Jika satu sumber gagal, sumber lain tetap dipaparkan. **Google Places tidak digunakan** (17 Nov 2026): syarat Google melarang data Places dipaparkan atas peta bukan Google (peta JalanGo ialah Mapbox).
- **Senarai:** kereta sewa dan homestay yang disiarkan (operator diluluskan sahaja), paling dekat dahulu. Tapis Semua / Kereta sewa / Homestay. Setiap kad: gambar utama, harga, kawasan, jarak, fakta ringkas dan lencana.
- **Peta:** butang **Peta** menunjukkan pin harga pada peta; tekan pin untuk kad listing.
- **Halaman listing (`/sewa/:id`):** galeri gambar, harga biasa dan hujung minggu, deposit, fakta (kereta: jenama, transmisi, tempat duduk, bahan api; homestay: jenis, bilik, tetamu, masa masuk/keluar, kemudahan, peraturan), kawasan servis kereta.
  - **Kalendar:** tarikh penuh dikelabukan; pilih tarikh mula dan akhir. Amaran jika julat termasuk tarikh penuh. Anggaran harga mengikut harga hujung minggu (homestay: malam Jumaat & Sabtu; kereta: Sabtu & Ahad).
  - **Lencana semakan:** kereta: ✓/✗ SSM, ✓/✗ Lesen APAD, ✓/✗ Insurans, dengan nota jika tiada lesen APAD. Homestay: "IC & pemilikan disemak".
  - **WhatsApp:** mesej siap dengan nama listing, tarikh dan pautan. Untuk kereta, pilihan **hantar lokasi saya** (pautan Google Maps) untuk ambil/hantar kereta.
  - Butang **telefon**, **arah** (buka di peta JalanGo) dan **kongsi**.
- **Tidak dipaparkan semasa memandu.**
- **Statistik untuk operator:** di Bisnes saya, setiap listing menunjukkan paparan, WhatsApp dan panggilan untuk 30 hari lepas. Dikira sekali sehari setiap peranti (ID rawak, tanpa akaun, IP atau lokasi).
- **Privasi:** jadual operator kekal tertutup; orang awam hanya nampak nama bisnes, bandar, nombor telefon dan lencana untuk operator yang diluluskan.

## Marketplace Fasa 1a: listing, gambar, kalendar (operator & admin)

Selepas bisnes diluluskan, **Bisnes saya** menunjukkan **Kereta saya / Unit homestay saya (n/10)**.

- **Tambah / sunting listing** (`/business/listings/:id`):
  - **Kereta:** jenama, model, tahun, tempat duduk, transmisi, bahan api, harga/hari, harga hujung minggu, deposit, insurans kereta itu (pilihan).
  - **Homestay:** jenis, tetamu maksimum, bilik tidur, bilik air, waktu daftar masuk/keluar, kemudahan, peraturan rumah, harga/malam, harga hujung minggu, deposit.
- **Lokasi:** butang **"Lokasi saya"** (GPS di premis), carian alamat atau tampal link Google Maps, atau seret pin di peta kecil. Nama kawasan diisi automatik.
  - **Homestay:** lokasi tepat.
  - **Kereta sewa:** lokasi pangkalan + **kawasan servis (km)**. Penyewa hantar lokasi ambil/hantar melalui WhatsApp (Fasa 1b).
- **Gambar:** kereta maksimum 8, homestay maksimum 12. Dikecilkan dan EXIF dibuang. **Setiap gambar disemak admin** sebelum dipaparkan. Gambar pertama ialah gambar utama (★ untuk tukar).
- **Kalendar kekosongan:** tekan tarikh untuk tanda **penuh** (12 bulan ke hadapan).
- **Status:** Draf, Menunggu semakan, Disiarkan, Dijeda, Ditolak (dengan nota).
  - Setiap perubahan maklumat dihantar untuk semakan semula.
  - **Jeda / Siar semula** tanpa semakan jika kandungan tidak berubah (hash kandungan semasa diluluskan).
- **Admin → Listing:** listing baru/berubah dan gambar baru. **Lulus / Tolak setiap gambar**, kemudian **Lulus & siar** (gambar yang menunggu turut diluluskan) atau **Tolak** (wajib nota). Semua tindakan direkod.
- **Pangkalan data:**
  - Migrasi: `20261117000000_marketplace_listings.sql`.
  - Jadual: `listings`, `listing_photos`, `listing_blocks`; bucket peribadi `listing-photos`.
  - Hanya listing **live** daripada operator **approved** dan gambar **approved** boleh dilihat orang awam.
- **Kod:** `services/listingService.ts`, `pages/ListingEditorPage.tsx`, `components/business/` (`MyListings`, `LocationPicker`, `AvailabilityCalendar`), `components/admin/ListingReview.tsx`.

## Marketplace Fasa 0: daftar operator (homestay & kereta sewa berlesen)

Pelan penuh ada dalam `docs/MARKETPLACE.md`. Fasa 0 hanya pendaftaran dan pengesahan. **Belum ada listing awam.**

- **Profil → "Ada homestay atau kereta sewa?"** membuka `/business` (halaman Bisnes saya):
  1. **Maklumat bisnes:** jenis (Homestay / Kereta sewa), nama, negeri, bandar, telefon/WhatsApp, SSM, penerangan. Kereta sewa wajib ada **SSM**. **Lesen APAD dan insurans adalah pilihan** (keputusan sementara pemilik). Jika diisi, tarikh tamat mesti masih sah. Jika salah satu tiada, operator mesti tanda **penafian**, yang direkod dengan masa pelayan (`licence_disclaimer_at`).
  2. **Dokumen pengesahan** (gambar atau PDF, maksimum 5 MB):
     - homestay: IC + bukti pemilikan/kebenaran;
     - kereta sewa: SSM (+ lesen APAD dan sijil insurans jika ada).
     Disimpan dalam bucket **peribadi** `operator-docs`, dan hanya boleh dilihat oleh pemilik dan admin (dengan 2FA).
  3. **Status:** Menunggu semakan, Perlu maklumat tambahan (dengan nota admin), Disahkan (percuma 6 bulan, tarikh dipaparkan), Ditolak, atau Digantung. Sebarang perubahan oleh operator menghantar bisnes untuk **disemak semula**.
- **Admin → Operator:** senarai "Perlu semakan" dan "Semua".
  - Setiap operator menunjukkan butiran, dokumen (pautan sementara), dokumen yang belum ada, dan amaran lesen/insurans tamat.
  - Butang **Lulus** (dimatikan jika dokumen belum lengkap atau lesen tamat), **Minta maklumat**, **Tolak** dan **Gantung**. Tiga yang terakhir wajib dengan nota.
  - Kelulusan memulakan **6 bulan percuma** (`free_until`).
  - Setiap keputusan direkod dalam jadual `admin_actions`.
- **Kod:**
  - Migrasi: `supabase/migrations/20261114000000_marketplace_operators.sql`.
  - `web/src/services/operatorService.ts`, `web/src/pages/BusinessPage.tsx`, `web/src/components/admin/OperatorReview.tsx`, `web/src/lib/operatorLabels.ts`.

---

## Rekod kemalangan dan amaran kawasan kerap kemalangan

**Apa:** sejarah kemalangan di sesuatu lokasi, dipaparkan di peta dengan gambar. Pemandu diberi amaran bila menghampiri kawasan yang kerap berlaku kemalangan ("titik hitam"). Idea ini datang dari senarai kemalangan di Simpang Taman Seri Dagang yang dikongsi di Facebook.

- **Di peta:** lencana merah ⚠ dengan bilangan kemalangan. Rekod dalam lingkungan 150 m dikira sebagai satu lokasi.
- **Tekan lencana:** senarai kemalangan, yang terbaru dahulu. Setiap rekod tunjuk tarikh, siang/malam, kenderaan (cth. Motosikal & Kereta), keadaan mangsa, nota, dan gambar yang diluluskan.
- **Undi:** pengguna lain boleh tekan "Betul" atau "Tak betul". Rekod yang mendapat ≥5 undi "Tak betul" (dan lebih 2× undi "Betul") disorok.
- **Tambah rekod:**
  - Dari kad tempat (cari tempat atau tekan lama di peta), tekan **"Rekod kemalangan di sini"**, atau dari lencana tekan **"Tambah rekod kemalangan di sini"**.
  - Boleh rekod kemalangan **lama, sehingga 2 tahun lepas**.
  - Had 10 rekod sehari bagi setiap pengguna.
- **Laporan live:** laporan "Kemalangan" yang disahkan oleh pemandu lain menjadi rekod secara automatik.
- **Gambar:**
  - Pilihan. Pengguna perlu akui bahawa gambar tidak menunjukkan mangsa, muka atau nombor plat yang jelas.
  - Gambar dikecilkan (1280 px) dan GPS/EXIF dibuang dalam telefon sebelum dimuat naik.
  - Disimpan dalam bucket **peribadi**, dan **hanya dipaparkan selepas admin lulus** (Admin → Gambar kemalangan).
- **Amaran navigasi:** lokasi dengan **≥2 kemalangan** dalam lingkungan 80 m dari laluan dipaparkan sebagai banner merah dalam 1 km. Pada 500 m, telefon bergetar dan suara berkata: *"Awas, kawasan kemalangan di hadapan."* (bilangan kemalangan pada banner)

**Had:**
- Rekod datang daripada pengguna, bukan data rasmi PDRM/JKR.
- Data dimuat untuk kawasan ~40 km di sekeliling peta.

**Kod:**
- Migrasi: `supabase/migrations/20261111000000_accident_records.sql` (jadual, undi, trigger dari laporan live, `review_accident_photo`, bucket `accident-photos` dan polisinya).
- `web/src/services/accidentService.ts`, `web/src/contexts/AccidentsContext.tsx`.
- `web/src/utils/accidentHotspots.ts`: pengelompokan, titik hitam di laluan, ayat amaran. Ujian: `accidentHotspots.test.ts`.
- `web/src/components/accidents/`: penanda peta, senarai rekod, borang tambah, banner amaran, semakan gambar admin.
- `web/src/hooks/useAccidentAlerts.ts`.

---

## Simpan laluan, ikut semula, balik ikut jalan sama

**Apa:** jalan yang anda lalui boleh diguna semula. Ini diminta oleh pengguna di Threads: *"boleh ke kita save map yang kita dah lalu, bila balik semula kita just buka map tu"*.

- **Ikut laluan ini:** navigasi ke destinasi yang sama melalui **jalan yang sama** seperti perjalanan dulu. Ini berbeza dengan "Go again", yang mengira laluan baru dan mungkin ikut jalan lain.
- **Balik jalan sama:** laluan yang sama tetapi arah terbalik, kembali ke titik mula perjalanan itu.
- **Simpan laluan:** beri nama (cth. "Rumah → Kampung") dan laluan itu disimpan dalam **Simpanan → Laluan**, dengan butang Ikut laluan, Balik jalan sama, Tukar nama dan Padam. Maksimum 30 laluan.

**Cara guna:** Simpanan → Perjalanan → buka satu perjalanan → bahagian "Laluan yang anda lalui".

**Bagaimana ia berfungsi:**
- Jejak GPS perjalanan (yang memang disimpan dalam telefon) diambil sampel kepada ≤18 titik.
- Titik-titik itu dihantar sebagai titik laluan (*via*) kepada router, supaya laluan baru ikut jalan yang sama.
- Banner "Ikut laluan …" dipaparkan dan boleh dibuang.

**Had:**
- Sejarah hanya menyimpan jejak untuk 10 perjalanan terakhir. Simpan laluan yang penting supaya ia tidak hilang.
- Untuk laluan dengan titik via, masa perjalanan dikira tanpa trafik langsung.
- Laluan yang disimpan hanya ada dalam telefon itu, tidak diselaraskan ke akaun.

**Kod:**
- `web/src/lib/savedRoutes.ts`: simpanan dalam telefon.
- `web/src/hooks/useFollowPath.ts`: ikut laluan / balik ikut jalan sama.
- `web/src/components/trips/SavedRoutes.tsx`: senarai laluan dan butang dalam setiap perjalanan.
- `RoutingContext.followPath()`.

---

## Admin (dengan 2FA)

**Apa:** halaman `/admin` (pautan di Profil, hanya untuk akaun admin), dengan tiga tab:
- **Kandungan dilaporkan:** sorok, pulihkan atau abaikan kandungan yang di-flag, dan sekat pengguna.
- **Gambar kemalangan:** Lulus atau Tolak.
- **Maklum balas:** mesej daripada pengguna.

**Notifikasi admin:**
- Setiap tab Admin menunjukkan **nombor merah** untuk perkara yang menunggu: operator baru, listing (baru, berubah atau gambar baru), laporan pengguna, gambar kemalangan dan mesej baru.
- **Loceng** di atas halaman Admin menunjukkan jumlah.
- Di luar halaman Admin: nombor merah pada tab **Profil** di bawah, dan **kad Admin** di Profil (di atas "Kongsi JalanGo"): aktif hari ini (+baru), aktif 7 hari (berapa dipasang), jumlah akaun, dan butang setiap barisan semakan (Operator, Listing, Laporan, Gambar, Mesej) dengan nombornya. Tekan butang untuk terus ke tab itu (`/admin?tab=...`). Tanpa sesi 2FA, kad hanya meminta pengesahan 2FA.
- Jika JalanGo dipasang di skrin utama, nombor juga muncul pada **ikon app** (Android Chrome, iPhone iOS 16.4+), jika telefon menyokong.
- Dikemas kini setiap minit, bila app dibuka semula dan selepas setiap tindakan admin. Hanya untuk admin dengan sesi 2FA (`admin_counts()`); pengguna lain tidak nampak apa-apa.

**Tab Statistik** (tab pertama):
- **Peranti aktif:** hari ini, 7 hari dan 30 hari, jumlah peranti, berapa yang guna app yang dipasang, dan peranti baru.
- **Carta harian 30 hari:** tekan sesuatu hari untuk lihat aktif, baru, carian dan laluan pada hari itu. Ada juga paparan jadual.
- **Komuniti:** akaun, laporan, rekod kemalangan (dan gambar yang menunggu semakan), laluan komuniti, jalan pintas, konvoi, kongsi live dan perjalanan.
- **Cara kiraan:** setiap peranti ada ID rawak dalam `localStorage`, dan ia "check-in" sekali sehari melalui `ping_activity()`. Tiada akaun, IP atau lokasi disimpan. Jadual `app_activity` tidak boleh dibaca terus. `admin_stats()` hanya untuk admin yang lulus 2FA.
- **Had:** pelayar berbeza, mod peribadi atau storan yang dipadam dikira sebagai peranti baru. Kiraan peranti bermula selepas ciri ini dilancarkan.

**Siapa admin:** akaun dalam jadual `public.admins` di Supabase. Ditambah oleh pemilik projek.

**Pengesahan dua langkah (2FA):**
- Kali pertama, admin imbas kod QR dengan aplikasi pengesah (Google Authenticator, Microsoft Authenticator, Authy).
- Selepas itu, setiap kali log masuk perlu kod 6 digit.
- Ia dikuatkuasakan dalam **pangkalan data**: `public.is_admin()` hanya benar bila sesi ada `aal2`. Kata laluan yang dicuri sahaja tidak cukup untuk lulus gambar, sorok kandungan atau sekat pengguna.

**Telefon hilang:** pemilik projek boleh padam faktor 2FA akaun itu di Supabase (Authentication → Users → pengguna → MFA), kemudian admin sediakan semula.

**Kod:**
- Migrasi: `supabase/migrations/20261112000000_admin_2fa.sql` (`is_admin()` perlukan aal2, dan `admin_status()`), dan `20261113000000_admin_stats.sql` (statistik).
- `web/src/lib/activity.ts`, `web/src/components/admin/StatsPanel.tsx`.
- `web/src/services/adminAuth.ts`, `web/src/components/admin/AdminTwoFactor.tsx`, `web/src/pages/AdminPage.tsx`.

---

## Navigasi

- **Anggaran tol pada pilihan laluan (Fasa A):** lencana **"Tol ~RM14–21"** menggantikan "Bertol" untuk kereta. Server kira jarak di jalan bertol daripada kelas jalan Mapbox (`toll` pada titik persimpangan setiap langkah → `tollMeters`); julat = jarak bertol × RM0.09–0.14/km (lebuh raya panjang ~0.09–0.11, lebuh raya bandar lebih mahal sekilometer), minimum RM1. Motosikal: lencana "Bertol" sahaja. Perbandingan kos kereta vs awam guna nilai tengah julat ini. Fasa B (jadual tol sebenar ikut plaza, bermula dengan PLUS/ELITE/LEKAS) menyusul.
- **Tol tepat (Fasa B, enjin siap, data menunggu):** `server/src/services/tolls.ts` padankan plaza tol pada laluan (nama dari Mapbox, cth. "Plaza Tol Sungai Besi" → "Plaza Tol Ayer Keroh") dengan jadual **kadar Kelas 1 rasmi** (`TOLL_TABLE`): plaza **sistem terbuka** (harga tetap setiap plaza) dan **sistem tertutup** (harga ikut pasangan plaza masuk/keluar, cth. PLUS). Jika **semua** plaza pada laluan ada harga → `route.tollFare` dan lencana **"Tol RM12.87"** (tanpa ~); jika ada plaza tanpa harga atau tanpa nama → kekal anggaran Fasa A. Jadual **kosong** sehingga kadar rasmi (LLM/PLUS) dibekalkan — kadar tidak sah tidak boleh dimasukkan (setiap jadual wajib ada `source` dan `asOf`).
- **Lencana lebuh raya dan nombor exit:** nombor laluan dipaparkan seperti papan tanda (E1, E2, E6 kuning; laluan persekutuan/negeri putih), bersama **"Exit 111"** bila Mapbox menyediakannya. Di sepanduk arahan utama, lencana exit **besar dan oren** (sejak 10 Dis 2026, dahulu kecil dan hijau, sukar dilihat semasa memandu); dalam senarai langkah ia kekal kecil (`web/src/components/navigation/RoadShields.tsx`, `utils/roadShields.ts`).
- **Ayat lorong:** "Guna 2 lorong kiri" / "Guna lorong paling kanan" dipaparkan dalam 2 km sebelum simpang, dan disebut sekali bersama arahan suara "dekat" ("Dalam 600 meter, ikut sebelah kiri… Guna dua lorong kiri."). Dikira daripada data lorong Mapbox (`utils/laneSentence.ts`).
- **Amaran plaza tol:**
  - Plaza tol dan gantri di laluan (dari `toll_collection` Mapbox) dipaparkan sebagai banner biru dalam 2 km, dan disebut sekali pada ~1 km: *"Plaza Tol Bukit Lanjan dalam 900 meter. Guna lorong RFID. Pastikan baki mencukupi."*
  - Tip ikut **Profil → Cara bayar tol** (RFID / Kad Touch 'n Go / SmartTAG / Kad debit-kredit).
  - **Had:** lokasi lorong RFID/TnG di setiap plaza belum ada (Mapbox/OSM tiada data ini). Dirancang sebagai sumbangan komuniti kemudian.
  - Kod: `utils/tollAlerts.ts`, `hooks/useTollAlerts.ts`, `components/navigation/TollBanner.tsx`, `lib/tollPayment.ts`.

- **Laluan dan arahan belokan:** laluan Mapbox dengan trafik langsung, beberapa pilihan laluan, dan pilihan **Elak tol**.
- **Skrin kekal hidup semasa navigasi:** Wake Lock; jika telefon melepaskannya (panggilan, notifikasi, suara), app minta semula serta-merta, bila kembali ke app, dan setiap 15 saat. Jika ditolak (cth. Mod Kuasa Rendah), video senyap kecil dimainkan berulang (teknik NoSleep). **Di iPhone/iPad (semua pelayar iOS ialah WebKit), video senyap dimainkan juga walaupun Wake Lock diterima**, kerana iOS kadang-kadang menerima kunci tapi skrin tetap malap selepas masa Kunci Auto (aduan pemilik, iPhone 16 Pro Max); jika iOS menjeda video (cth. selepas suara arahan), ia disambung semula setiap 15 saat. Jika itu pun gagal, banner: *"Telefon tidak benarkan skrin kekal hidup… Matikan Mod Kuasa Rendah, atau Tetapan → Paparan → Kunci Auto: Jangan."* **Chrome, Firefox atau Edge di iPhone:** di pelayar ini, iOS boleh tetap mengunci skrin walaupun Wake Lock dan video kelihatan berjaya, jadi tiada amaran dipaparkan (aduan pemilik: Chrome, iPhone 16 Pro Max, skrin malap kemudian terkunci). Semasa navigasi, tip sekali dipaparkan: *"Di iPhone, Chrome tak dapat pastikan skrin kekal hidup. Buka JalanGo dalam Safari → Kongsi → Tambah ke Skrin Utama, atau set Kunci Auto: Jangan."* Tip hilang selepas pengguna menekan "Faham". Pengesanan pelayar: `isIOSOtherBrowser()` (CriOS/FxiOS/EdgiOS/OPiOS/GSA).
- **Panduan suara BM/EN:** arahan dalam Bahasa Melayu atau Inggeris, dengan had laju dan nombor jalan.
- **Peta ikut arah kereta tanpa navigasi (Dis 2026, maklum balas pemilik "kereta mengiring"):** bila memandu tanpa laluan dan peta sedang mengikut lokasi (butang 🎯 aktif), peta berpusing ikut arah kereta pada kelajuan ≥ ~15 km/j, supaya kereta sentiasa menghala ke atas skrin seperti semasa navigasi. Bila berhenti atau perlahan, peta kekal pada arah terakhir (arah GPS tak tepat ketika itu); butang kompas kembalikan ke utara. Seret peta untuk berhenti mengikut. Kod: `freeDriveBearing()` dalam `web/src/utils/freeDrive.ts`, `MapView.tsx`. Ujian: `freeDrive.test.ts`.
- **Suara ringkas (Dis 2026, aduan pengguna "JalanGo bercakap terlalu panjang"):**
  - **Belokan:** nama jalan disebut sekali sahaja, pada amaran "dekat" (300 m di bandar, 600 m di lebuh raya), bersama panduan lorong. Papan tanda ("menghala Klang / Shah Alam") hanya disebut jika jalan tiada nama. Amaran "jauh" (2 km) hanya di lebuh raya dan sebut tindakan sahaja ("Dalam 2 kilometer, belok kiri"). Pada simpang: "Belok kiri" sahaja. Di bandar, dua arahan setiap belokan (dahulu tiga).
  - **Amaran:** "Awas, kawasan kemalangan di hadapan." (bilangan kemalangan kekal pada banner), "Banjir di hadapan." (tanpa "Pandu berhati-hati"), "Kamera AWAS, 800 meter, had 90.", "Plaza Tol Sungai Besi, 1 kilometer. Lorong Touch 'n Go." (tip penuh kekal pada banner), laporan "Polis, 500 meter di hadapan.", "Kenderaan dari depan. Jangan potong.", konvoi "Ali ketinggalan 3 kilometer.", sampai "Anda telah sampai."
  - Skrin dan senarai langkah masih tunjuk ayat penuh. Kod: `maneuverPhrase()` / `ActionDetail` dalam `web/src/utils/voiceInstructions.ts`, `web/src/hooks/useVoiceGuidance.ts`, `tollPhrase()`, `hotspotPhrase()`, `areaPhrase()`, `eventPhrase()`. Ujian: `voiceInstructions.test.ts` dan lain-lain.
- **Bahasa paparan ikut tetapan BM/EN:** semua teks skrin (butang, label, mesej ralat, label kemudahan/jenis/hari) bertukar bila bahasa ditukar ke English. Ujian `i18n.guard.test.ts` gagalkan CI jika ada teks baru tanpa `t()`. Sedia untuk Thai, Indonesia dan Filipino (`Msg` terima `th`/`id`/`fil`, jatuh ke English jika tiada).
- **Butang "Tengah" (navigasi):** bulat, di atas bulatan laju kenderaan, muncul bila peta dialih dari kereta.
- **Laluan semula automatik:** bila pemandu tersasar dari laluan, laluan baru dicari secara automatik.
  - **Lebih cepat di simpang kecil (Dis 2026, aduan pemilik "terlepas simpang kecil tapi masih tunjuk laluan asal"):** dahulu perlu >60 m dari laluan untuk 3 bacaan GPS (~10 s di bandar). Kini: (1) had jarak 35 m bila GPS baik (ketepatan ≤15 m), kekal 60 m (atau 1.5× ketepatan) bila GPS lemah; (2) **arah kereta**: pada ≥15 km/j dan ≥20 m dari garisan, jika arah kereta beza >60° dari arah laluan 30 m di hadapan (cth. terus lurus di simpang yang sepatutnya belok), dikira tersasar; (3) 2 bacaan berturut-turut sahaja (dahulu 3); (4) jeda antara reroute 10 s (dahulu 15 s); (5) semasa reroute, tunggu laporan banjir/jalan ditutup ≤0.7 s sahaja (dahulu 1.5 s). GPS lemah (>75 m) atau jurang GPS kekal tidak dikira. Kod: `web/src/utils/offRoute.ts` (`isOffRoute`, `bearingAhead`), `RoutingContext.tsx`. Ujian: `offRoute.test.ts`.
- **Mod isyarat lemah:** laluan disimpan dalam telefon, dan banner luar talian dipaparkan bila internet terputus.
- **Itinerari:** beberapa hentian dalam satu perjalanan.
  - **Tambah hentian terus dalam skrin Itinerari (30 Nov 2026, permintaan pemilik untuk pemandu pelancong):**
    - Kotak carian di bahagian atas helaian Itinerari, menggunakan carian yang sama dengan bar utama: nama tempat, alamat, poskod, link Google Maps, "lat, lng".
    - Tekan **Tambah** pada hasil carian; hentian masuk terus ke senarai, dan tempat yang sudah ada ditanda "Ditambah".
    - Aliran: tambah semua hentian dahulu, susun dengan anak panah, kemudian tekan **Pergi**.
    - Had: 20 hentian; kotak dimatikan bila had dicapai.
  - Cara lama (kad tempat → "+ Itinerari") kekal.
  - Kod: `web/src/components/itinerary/AddStopSearch.tsx`, `ItinerarySheet.tsx`.
- **Amaran kamera laju dan AWAS:** data OSM dari Geofabrik, dikemas kini mingguan, ditambah laporan komuniti.
- **Amaran "Jangan potong" (eksperimen):** perlu dihidupkan sendiri dan diakui oleh pengguna.

## Carian

- **Carian tempat:** Mapbox Search Box. Bila hasil kurang, carian beralih ke OpenStreetMap (Photon).
- **Nama separuh atau terpisah:** "Awana Sky" dan "awana sky way" pun dijumpai (`server/src/services/mapbox.ts`).
- **Tampal link Google Maps:** link `maps.app.goo.gl/…`, `google.com/maps/…` atau koordinat "3.40, 101.78" terus menjadi destinasi (`server/src/services/mapsLink.ts`, `GET /api/geo/link`).
- **"Cari di Google Maps":** pautan biasa (bukan API) bila tempat tidak dijumpai.
- **Carian suara:** tekan 🎤 dan sebut destinasi. JalanGo cari tempat itu, buat laluan, dan membaca laluan tersebut (`web/src/components/voice/VoiceSearch.tsx`).
- **Tekan lama pada peta:** pilih titik tepat sebagai destinasi.

## Musim banjir: laporan banjir + amaran cuaca
- **Laporan banjir "boleh lalu?":** bila lapor **Banjir**, wajib pilih **"Boleh lalu, perlahan"** atau **"Tak boleh lalu"** (lajur `traffic_reports.flood_passable`, hanya untuk banjir; laporan lama = tidak dinyatakan). Tajuk di mana-mana (amaran di laluan, suara, kad laporan, senarai laporan): "Banjir · tak boleh lalu" / "Banjir · boleh lalu perlahan". Tamat sendiri selepas 12 jam (sedia ada), pengesahan "masih ada / dah surut" seperti laporan lain.
- **Laluan elak banjir:** semasa mengira laluan memandu (termasuk reroute), app ambil laporan banjir **tak boleh lalu** yang aktif dalam kotak perjalanan (+15 km), buang yang dalam 300 m dari titik mula/destinasi, ambil ≤10 yang paling dekat dengan perjalanan (`utils/floodAvoid.ts`, ≤1.5 s, gagal = laluan biasa), dan server minta Mapbox `exclude=point(lng lat)` (bersama `toll` jika Elak tol). Jika tiada laluan lain, server kira semula tanpa titik itu (`avoided: 0`). Panel laluan: "🌊 Laluan mengelak N kawasan banjir yang dilaporkan tak boleh lalu."
- **Sumbangan pelapor dan lencana (Dis 2026):** untuk galakkan lebih ramai melapor (laporan kini mengubah laluan).
  - **Kiraan "pemandu diberi amaran":** bila app umumkan laporan di hadapan semasa navigasi (sekali setiap laporan setiap perjalanan, bukan laporan sendiri), ia panggil `count_report_alert(report_id)`. Jadual `report_alerts` simpan jumlah sahaja: tiada ID peranti, akaun, lokasi atau masa. Hanya laporan aktif dikira. Peranti yang pilih keluar statistik, peranti admin dan bot tidak mengira.
  - **Profil → kad "Sumbangan anda"** (log masuk): bilangan laporan, pengesahan daripada pemandu lain, pemandu diberi amaran (`my_report_impact()`), dan lencana: **Pelapor** (1 laporan), **Pelapor Aktif** (10), **Wira Jalan** (50 laporan dan 25 pengesahan), dengan "N laporan lagi untuk lencana …". Tiada laporan: pautan "Nampak sesuatu di jalan? Lapor…".
  - **Skrin sampai:** "Terima kasih! Laporan anda bulan ini telah memberi amaran kepada N pemandu." jika ada; jika tiada laporan bulan ini: galakan "Tekan 📣 untuk lapor".
  - Migrasi `20261227000000_reporter_impact.sql`. Kod: `web/src/lib/reporterImpact.ts`, `components/reports/ReporterImpactCard.tsx`, `useRouteAlerts.ts`. Ujian: `reporterImpact.test.ts`. Privasi dikemas kini (BM/EN).
- **Laluan elak jalan ditutup dan kemalangan (Dis 2026):** laporan JalanGo kini mengubah laluan, bukan sekadar beri amaran (Waze buat begini dengan laporannya sendiri).
  - **Jalan ditutup:** laporan "jalan ditutup" yang aktif dikecualikan dari laluan dengan cara sama seperti banjir (`exclude=point`, kongsi had 10 titik). Berhenti dielak bila lebih ramai undi "dah tiada" berbanding "masih ada". Panel: "Laluan mengelak N jalan yang dilaporkan ditutup."
  - **Kemalangan:** tidak dikecualikan terus (biasanya satu arah lebuh raya masih boleh lalu, dan titik itu boleh tertutup arah bertentangan juga). Sebaliknya, jika laluan terpantas lalu dalam 25 m dari kemalangan yang **disahkan sekurang-kurangnya seorang pemandu lain** (dan tidak dikalahkan undi "dah tiada"), app buka laluan alternatif yang bebas kemalangan jika ia lambat ≤10 minit dan ≤25%. Panel: "Laluan ini mengelak kemalangan yang disahkan pemandu lain. Laluan terpantas melaluinya." Pengguna masih boleh pilih laluan terpantas. Tidak digunakan semasa reroute (kekal elak pusingan U).
  - Kod: `avoidKind()`, `pickAvoidPoints()`, `confirmedAccidents()`, `pickClearRoute()` dalam `web/src/utils/floodAvoid.ts`; `fetchRouteChangingReports()` dalam `reportsService.ts`; `RoutingContext.tsx`, `RoutePanel.tsx`. Ujian: `floodAvoid.test.ts`.
- **Amaran cuaca MetMalaysia:** `GET /api/weather/warnings` (data.gov.my `weather/warning`, cache 10 min) — hanya amaran darat (ribut petir, hujan lebat/berterusan, cuaca buruk); amaran laut dan "Tiada Nasihat" dibuang; negeri dikesan dari teks BM/EN. App kenal pasti negeri anda tanpa rangkaian (bandar terdekat daripada ~120 bandar, `utils/malaysiaState.ts`) dan papar banner kuning di peta (negeri anda). Di panel laluan, amaran ini kini dipaparkan dalam kad **Risiko laluan** (lihat di bawah) untuk semua negeri yang dilalui. Contoh banner: "Amaran Ribut Petir · Selangor · sehingga 1:00 PTG · MetMalaysia"; tekan untuk teks penuh (daerah), X untuk sorok amaran itu. Tiada lokasi dihantar untuk ini.
- Suapan paras air sungai JPS di data.gov.my (`flood-warning`) **lapuk sejak Feb 2024**, jadi belum diguna; boleh ditambah bila JPS/data.gov.my hidupkan semula.

## Skrin navigasi lebih bersih, laluan terpantas, waktu buka (30 Nov 2026)
Maklum balas pemilik: kad terlalu banyak sehingga jalan tidak kelihatan; amaran kemalangan terlalu panjang; laluan ke Langat Murni bukan yang terpantas.
- **Semasa memandu, kad dijadikan ikon kecil:**
  - "Berkongsi live" → pil hijau kecil **"Live"**; tekan untuk pautan dan **Henti kongsi live**.
  - Itinerari → pil ungu kecil **"1/4"**; tekan untuk senarai hentian.
  - Peringatan kawasan → pil kuning kecil **"⚠ Kawasan kerap kemalangan · 300 m"** (tiada tajuk panjang atau sumber; butiran penuh kekal dalam kad Risiko laluan sebelum Mula).
  - Selepas kawasan: pil kecil "Kawasan tadi masih bahaya? 👍 👎 ✕" (pengguna log masuk sahaja; hilang selepas 20 s).
  - Suara dipendekkan: "Kawasan kerap kemalangan di hadapan."
  - Kawasan berjejari lebih 5 km (contohnya titik pusat daerah) tidak diumumkan semasa memandu kerana terlalu kabur; ia masih tersenarai dalam kad Risiko laluan.
- **Laluan terpantas dipilih secara automatik:** panel laluan kini dibuka pada pilihan dengan masa perjalanan paling singkat (`fastestIndex`), bukan sekadar laluan pertama Mapbox. Selepas tersasar (reroute), logik lama (elak pusingan U) kekal.
- **Waktu buka di kad tempat (30 Nov 2026):**
  - Pelayan menghantar waktu buka daripada Mapbox Search Box (`openHours`, `openPeriods` dalam `server/src/services/mapbox.ts`).
  - Semakan production: kira-kira 70% hasil restoran Mapbox ada waktu buka; tempat daripada OpenStreetMap belum ada.
  - Hari: 0 = Ahad hingga 6 = Sabtu. Ini disahkan dengan bank (hanya 1–5) dan pejabat pos (1–6).
  - Kad tempat memaparkan:
    - **"Buka · tutup 10:30 PM"**;
    - **"Tutup tak lama lagi · 10:30 PM"** (≤60 min);
    - **"Tutup · buka esok 11:00 AM"** atau **"buka Isnin 9:30 AM"**;
    - **"Buka 24 jam"**.
  - Kedai yang tutup lepas tengah malam, dan kedai yang tutup pada hujung minggu, dikira dengan betul (`web/src/utils/placeHours.ts`, ujian `placeHours.test.ts`).
  - Tiada waktu buka = tiada baris (bukan "tutup").
  - Tooltip: "Waktu buka daripada Mapbox; mungkin berubah (cuti umum, Ramadan)."
  - Pautan kad tempat: "Waktu buka & review di Google Maps".
- **Kod:** `LiveShareBanner.tsx` (`compact`), `ItineraryChip.tsx` (`compact`), `AreaAlertBanner.tsx`, `useAreaAlertsNav.ts` (`NAV_MAX_RADIUS_M`), `areaAlertKinds.ts`, `routeProgress.ts` (`fastestIndex`), `RoutingContext.tsx`, `PlaceCard.tsx`.

## Prototaip e-hailing untuk pelabur: JalanGo Ride (DEMO, Fasa 1) (1 Dis 2026)
Permintaan pemilik: pelabur mahu melihat produk yang berjalan; prototaip untuk penumpang biasa seperti Grab.
- **Halaman `/demo/ride`** (berasingan daripada app utama, `noindex`, tiada pautan dari menu). Setiap skrin ditanda **DEMO**: "Prototaip untuk demonstrasi sahaja: tiada tempahan sebenar, tiada pemandu sebenar, tiada bayaran."
- **Aliran:**
  1. Titik ambil = lokasi GPS anda (atau contoh di KL jika tiada lokasi).
  2. Cari destinasi (carian JalanGo sebenar).
  3. Laluan dan masa sebenar (Mapbox, trafik semasa), dan **anggaran tambang demo** untuk Kereta (4) dan XL (6): asas RM3 + RM0.80/km + RM0.20/min, minimum RM6, XL ×1.4, julat ±7%. Ini bukan tarif sebenar (`utils/rideDemo.ts`).
  4. **Tempah (demo)** → "Mencari pemandu…" → **Pemandu Demo** (nama, kereta dan plat "DEMO 1234", jelas fiksyen) bergerak di peta dari ~1.2 km ke titik ambil melalui laluan sebenar, dengan kiraan masa tiba.
  5. "Pemandu sudah tiba" → **Mula perjalanan (demo)** → kereta bergerak ke destinasi.
  6. **Anda telah tiba**: tambang demo, rating bintang (tidak disimpan), dan **Tempah lagi**.
  - Masa dimainkan dengan laju (10–30 saat setiap bahagian) supaya sesuai untuk video pitch.
- **Data dan privasi:** tiada apa-apa disimpan atau dihantar kepada sesiapa; tiada migrasi. Lokasi hanya digunakan dalam telefon dan untuk mengira laluan (seperti navigasi biasa). Halaman Privasi tidak berubah.
- **Fasa 2 (1 Dis 2026): tempahan sebenar antara dua telefon, versi DEMO.**
  - **Penumpang (`/demo/ride`), dua tab:**
    - **Perjalanan:** dari A ke B, seperti Grab.
    - **Pelancong:** pemandu dan kereta untuk 2–10 jam, dengan senarai sehingga 8 tempat lawatan. Kadar demo sejam: Kereta RM40, XL RM55.
    - Bila log masuk, tempahan dihantar kepada **pemandu demo sebenar** di telefon lain. Status dan kedudukan pemandu dikemas kini setiap 3 saat, dengan anggaran masa tiba (garis lurus, 25 km/j).
    - Jika tiada pemandu dalam 45 saat, atau tanpa log masuk: **pemandu simulasi** (Fasa 1).
  - **Pemandu (`/demo/driver`, perlu log masuk):**
    - Isi kenderaan, plat demo dan tempat duduk, kemudian **Online**.
    - Nampak tempahan dalam 30 km (30 minit terakhir), dengan jarak dan tambang.
    - **Terima** → **Saya sudah tiba** → **Mula perjalanan/lawatan** → **Selesai/Tamat lawatan**, atau **Lepaskan**.
    - Pautan **Navigasi** membuka JalanGo pada titik ambil, destinasi atau setiap tempat lawatan.
    - Kedudukan dihantar setiap 5 saat semasa online.
  - **Pangkalan data:** migrasi `20261215000000_ride_demo.sql` (tambahan sahaja).
    - Jadual `ride_demo_drivers` dan `ride_demo_trips` **tiada sebarang hak akses klien**; semua melalui fungsi `ride_demo_*` (security definer).
    - Pemandu tidak pernah nampak ID akaun penumpang, dan penumpang tidak nampak ID akaun pemandu.
    - Satu tempahan terbuka bagi setiap penumpang; maksimum 30 tempahan sehari.
    - Tempahan terbuka tamat selepas 30 minit.
    - Dua pemandu tidak boleh mengambil tempahan yang sama, dan status tidak boleh dilangkau.
    - Tempahan lebih 30 hari dipadam.
    - Tiada Realtime: polling sahaja.
    - Ujian tempatan: `scripts/ride-demo/ride_demo_local_test.sql` (19/19). Ujian dua pelayar (penumpang dan pemandu) terhadap Supabase tempatan: aliran Perjalanan dan Pelancong lulus hujung ke hujung.
  - **Privasi:** halaman Privasi (BM/EN) menerangkan data demo; tarikh 1 Dis 2026.
  - **Belum ada (Fasa 2):** bayaran, padanan automatik, sejarah perjalanan, notifikasi, rating yang disimpan (padanan, sejarah dan rating ditambah dalam Tourist Mobility di bawah). Operasi sebenar memerlukan syarikat dan lesen perantaraan APAD.
- **Tourist Mobility / Investor Demo 2.0 (1 Dis 2026, migrasi `20261216000000_tourist_mobility_m1.sql`, tambahan sahaja):**
  - **Empat perkhidmatan** di `/demo/ride`: **Lapangan terbang** (10 lapangan terbang Malaysia, arah ke/dari, nombor penerbangan, bilangan beg), **Terus** (A ke B), **Ikut jam** (2–10 jam, tempat lawatan) dan **Banyak hentian**.
  - **Kategori kenderaan fleksibel** dalam jadual `vehicle_categories` (bukan lagi Kereta/XL tetap): Sedan, MPV, Van 10 orang, Premium, Mesra OKU. Setiap kategori ada tempat duduk, had beg dan kadar sendiri; admin boleh tambah atau ubah. Kategori yang terlalu kecil untuk bilangan beg dimatikan.
  - **Tambang dikira di pelayan** daripada kadar kategori; nilai daripada klien diabaikan. Klien hanya memaparkan anggaran yang sama (`categoryQuote`).
  - **Tempahan berjadual** sehingga 14 hari ke hadapan; dihantar kepada pemandu dari 30 minit sebelum masa.
  - **Padanan pintar:** tempahan ditawarkan kepada **seorang** pemandu terdekat (kategori sama, online, kedudukan < 2 minit, dalam 30 km, tidak sibuk) selama **20 saat**, dengan bunyi dan getaran. Tolak atau tamat → pemandu seterusnya. Dikira semasa pemandu polling (tiada penjadual).
  - **PIN 4 digit** dijana di pelayan: pemandu mesti masukkan PIN penumpang untuk mula perjalanan.
  - Kad pemandu menunjukkan operator dan purata rating. **Rating disimpan**; **sejarah** untuk penumpang dan pemandu (dengan pendapatan demo).
  - Tempahan v1 (tanpa kategori) masih berfungsi melalui fungsi lama; fungsi lama tidak boleh mengambil tempahan v2.
  - Ujian tempatan: `scripts/ride-demo/tourist_mobility_local_test.sql` (30/30) dan ujian v1 (19/19).
  - **Masih simulasi:** tiada bayaran, tiada notifikasi push (bunyi hanya bila skrin dibuka), tiada pengesahan pemandu sebenar.
- **JalanGo Smart Negotiation (2 Dis 2026, DEMO / Beta komuniti, migrasi `20261217000000_smart_negotiation.sql`, tambahan sahaja):**
  - **Harga cadangan dari pelayan:** bila log masuk, `POST /api/ride/quote` (perlu log masuk, had 20/min, `guardUsage`) mengira laluan sendiri melalui Mapbox dan menyimpan sebut harga (sekali guna, tamat 15 min) dalam `ride_demo_quotes`. **Jarak dan masa dari telefon tidak lagi digunakan** untuk harga tempahan baharu. Setiap kategori dapat harga cadangan tunggal, had bawah dan had atas.
  - **Peraturan dalam `ride_pricing_rules`** (admin boleh ubah, tiada dalam kod): had bawah 70%, had atas 150% harga cadangan, 4 pusingan, 45 saat setiap tawaran, pembundaran RM0.50, komisen 9%, sebut harga 15 min.
  - **Rundingan dua hala:** penumpang terima harga cadangan atau tawar harga sendiri. Tawaran dihantar kepada seorang pemandu terdekat; pemandu boleh terima, tawar balas atau tolak; penumpang boleh terima, tawar balas, tolak atau batal. Pusingan terakhir: terima atau tolak sahaja.
  - Status tawaran: `pending`, `countered`, `accepted`, `rejected`, `expired`, `cancelled`; sejarah penuh dalam `ride_demo_fare_offers` (satu tawaran terbuka sahaja bagi setiap tempahan).
  - **Ditolak atau tamat masa:** tempahan pergi ke pemandu seterusnya, bermula semula dengan tawaran asal penumpang. Pemandu yang ditolak, atau yang tawaran balasnya dibiarkan tamat oleh penumpang, tidak ditanya lagi.
  - **Harga dikunci** bila diterima: `agreed_fare`, komisen 9% (tol dikecualikan), pendapatan bersih pemandu. Trigger menyekat sebarang perubahan selepas dikunci. Pemandu yang melepaskan tempahan berharga terkunci membatalkannya.
  - Tol dibayar terus oleh penumpang (tepat jika jadual rasmi ada, jika tidak anggaran "~"), tanpa komisen.
  - Aplikasi lama: `ride_demo_my_offers` dan `ride_demo_accept_v2` masih berfungsi (terima tawaran penumpang).
  - Ujian tempatan: `scripts/ride-demo/smart_negotiation_local_test.sql` (41/41), ujian lama 30/30 dan 19/19. Ujian dua pelayar dengan server sebenar (Mapbox diganti): cadangan RM63.50 → P RM53.50 → D RM59.50 → P RM56.50 → diterima, komisen RM5.09; penolakan menghantar tempahan ke pemandu lain.
  - **Privasi:** halaman Privasi (BM/EN) dikemas kini; tarikh 2 Dis 2026.
  - **Kod:** `server/src/routes/ride.ts`, `web/src/components/rideDemo/Negotiation.tsx`, `web/src/utils/negotiation.ts` (dengan ujian).
- **Penumpang: "Ke mana?" dahulu (2 Dis 2026, tiada perubahan pangkalan data atau server):**
  - Skrin utama `/demo/ride` seperti e-hailing: titik ambil (lokasi anda, boleh ditukar) dan satu kotak besar **"Ke mana?"**. Pilih destinasi, terus nampak kenderaan dan harga.
  - **Terkini:** destinasi daripada sejarah tempahan anda sendiri (nama sahaja); sentuh untuk mengisi carian.
  - **Servis lain** sebagai cip: Airport, Sewa ikut jam, Banyak hentian (borang khas dengan butang ← kembali).
  - **Airport dikesan sendiri** bila destinasi atau titik ambil ialah lapangan terbang (dalam 2 km dan bernama seperti lapangan terbang, atau dalam 500 m). Titik terminal yang boleh dilalui kereta digunakan. Medan no. penerbangan dan beg hanya muncul untuk perjalanan lapangan terbang.
  - **Masa:** "Sekarang" secara lalai; "Jadualkan untuk kemudian" di skrin harga.
  - **Kenderaan:** Sedan, MPV dan Van dahulu; Premium di bawah "Lagi kenderaan"; Mesra OKU melalui "Perlukan kenderaan mesra OKU". Dikumpul ikut ciri kategori (data), bukan kod.
  - **Cadangan:** kenderaan terkecil yang muat untuk bilangan penumpang dan beg (tanda "Disyorkan"); pilihan pengguna sendiri dikekalkan. Bilangan penumpang tidak disimpan.
  - Rundingan harga, PIN, tempahan berjadual dan semua servis Tourist Mobility tidak berubah. Halaman pemandu tidak berubah.
  - Kod: `web/src/utils/ridePlanner.ts` (dengan ujian). Ujian dua pelayar: 24 semakan aliran penumpang lulus.
  - **Skrin carian penuh (2 Dis 2026):** tekan "Ke mana?" untuk membuka skrin carian penuh dengan identiti JalanGo (jade, BM, label DEMO):
    - **Sekarang / Nanti** di atas; "Nanti" membuka pilihan masa ambil.
    - Titik ambil (alamat lokasi anda, melalui carian alamat sedia ada) dan destinasi bertindan; titik ambil boleh ditukar terus di situ, dengan "Guna lokasi saya".
    - Tab **Terkini** (sejarah tempahan sendiri) dan **Lapangan terbang** (10 lapangan terbang, satu sentuhan, terus ke perjalanan airport).
    - Butang **+** dan "Perlu bantuan?" ke Banyak hentian dan Sewa ikut jam.
    - "Tukar" titik ambil membuka skrin carian yang sama (tiada kotak carian kedua dalam panel). Semua kotak input penumpang 16px supaya iPhone tidak zum dan memotong skrin.
    - Kod: `web/src/components/rideDemo/RideSearchScreen.tsx`. Ujian dua pelayar: 18 semakan skrin carian dan 23 semakan aliran penumpang lulus.
    - **Tempat disahkan JalanGo di atas (3 Dis 2026):** data peta Mapbox kurang untuk terminal dan lorong e-hailing, jadi bila penumpang menaip "klia", "klia2 departure", "terminal 1", "airport", "e-hailing" dan seumpamanya, **titik ambil rintis** (Admin › Ride Rintis › Pickup point) dan **terminal lapangan terbang** muncul paling atas dengan ikon tanda/kapal terbang dan label "Titik ambil rasmi JalanGo" / "Lapangan terbang"; hasil Mapbox yang sama nama tidak diulang. Padanan setiap perkataan (BM/EN, "klia2" = "klia 2"). Kod: `web/src/utils/pinnedPlaces.ts` (+ ujian).
  - **Mercu tanda titik ambil (2 Dis 2026):** "lokasi saya" kini dipaparkan sebagai premis terkenal terdekat dalam 300 m (kedai serbaneka seperti 7-Eleven, KK Mart, 99 Speedmart; jika tiada, stesen minyak) beserta jarak dan nama jalan, contohnya "Dekat 7-Eleven Taman Langat Murni · 80 m · Jalan TM 3". Poskod kosong seperti "42700" tidak lagi dipaparkan. Teks ini menjadi nama titik ambil tempahan, jadi pemandu nampak mercu tanda itu dalam tawaran. Guna carian kategori sedia ada (`/api/geo/category`), tiada perubahan server atau pangkalan data.
    - Teks "Tukar" diganti dengan **ikon lokasi semasa** (kembali ke lokasi GPS); tekan baris titik ambil untuk menukarnya.
    - Kod: `web/src/utils/pickupLandmark.ts` (dengan ujian). Ujian dua pelayar: 24 semakan lulus.
- **Kod:**
  - `web/src/pages/RideDemoPage.tsx` dan `DriverDemoPage.tsx`
  - `components/rideDemo/` (`useRideMap`, `RideDemoParts`)
  - `services/rideDemoService.ts`
  - `utils/rideDemo.ts` (ujian `rideDemo.test.ts`)
  - laluan dalam `App.tsx`

## Pilihan laluan: elak tol, elak lebuh raya, perbandingan (30 Nov 2026)
Permintaan pemilik: ada pengguna mahu cepat, ada yang tidak mahu tol; ikut kebiasaan Waze dan Google Maps.
- **Pilihan lalai = paling cepat:** senarai laluan disusun mengikut masa (terpantas di atas) dan yang terpantas dipilih. Selepas tersasar, logik elak pusingan U kekal.
- **Butang "Elak tol" dan "Elak lebuh raya"** di bawah tajuk panel laluan (memandu sahaja; tiada dalam tab Awam atau jalan kaki):
  - Pelayan menghantar Mapbox `exclude=toll` dan/atau `exclude=motorway` (`avoidMotorways` dalam `/api/directions`).
  - **Diingat dalam telefon** (`localStorage` `jalango:route-prefs`) untuk perjalanan seterusnya, dengan nota "Diingat untuk perjalanan seterusnya".
- **Label perbandingan** pada setiap pilihan selain yang terpantas, contohnya **"+6 min · jimat tol ~RM8"** (`compareToFastest` dalam `utils/tripCost.ts`; anggaran tol nilai tengah, kereta sahaja).
- Elak lebuh raya belum diuji dengan Mapbox sebenar (perlu disemak selepas deploy).
- **Kod:** `RoutePanel.tsx` (`OptionToggle`), `RoutingContext.tsx`, `services/routingService.ts`, `server/src/routes/directions.ts`, `server/src/services/directions.ts`. Ujian: `directions.test.ts`, `tripCost.test.ts`.

## Safety & Alert Fasa 1: Risiko laluan (30 Nov 2026)
Keputusan pemilik (30 Nov 2026): Safety & Alert System dikeluarkan daripada KIV. Fasa 1 hanya menggunakan data yang sudah ada: tiada sumber baharu, tiada migrasi, dan tiada data baharu dihantar.
- **Kad "Risiko laluan"** di panel laluan, di atas pilihan laluan, untuk laluan yang dipilih (memandu dan berjalan). Kad ini menggantikan banner cuaca di panel laluan.
  - **Tahap:**
    - **Risiko tinggi** (merah): amaran "cuaca buruk" MetMalaysia di negeri yang dilalui, **jalan ditutup** di laluan, atau **banjir tak boleh lalu** di laluan.
    - **Berhati-hati** (kuning): amaran cuaca lain, laporan kemalangan, bahaya, kerja jalan, kenderaan rosak atau banjir boleh lalu di laluan, atau titik hitam kemalangan.
    - **Tiada amaran diketahui** (hijau): tiada data di atas. Ini **bukan** jaminan keselamatan, dan kad menyatakannya.
  - Baris ringkas (contoh "Amaran Ribut Petir · 2 laporan · 1 titik hitam · 3 kamera AWAS"). Tekan untuk senarai penuh:
    - setiap amaran cuaca dengan negeri;
    - setiap jenis laporan, dengan bilangan dan jarak laporan pertama dari titik mula;
    - titik hitam, termasuk yang ada kes maut;
    - kamera AWAS/AES;
    - nota sumber.
  - Kamera AWAS dipaparkan sebagai maklumat sahaja dan tidak menaikkan tahap risiko. Kesesakan, polis dan SJR tidak dikira sebagai risiko keselamatan.
- **Data:**
  - **Negeri yang dilalui:** laluan disampel setiap ~5 km, kemudian `stateAt` (dalam telefon, tanpa rangkaian).
  - **Sempadan Sepang (Dis 2026, aduan pemilik):** amaran ribut Putrajaya dipaparkan di Jalan Labohan Dagang (Sepang, Selangor) kerana pekan terdekat dalam senarai `stateAt` ialah Putrajaya. Ditambah Salak Tinggi, KLIA, Dengkil, Cyberjaya (Selangor) dan satu titik Putrajaya lagi. Ujian dalam `malaysiaState.test.ts`.
  - **Laporan komuniti:** yang aktif dan belum tamat dalam kotak laluan (+1 km), dibaca daripada view awam `traffic_reports_public`. Ia dipadankan jika ≤50 m dari garis laluan.
  - **Rekod kemalangan:** view awam `accident_records_public`, kemudian kluster titik hitam (2 rekod atau lebih, ≤80 m dari laluan).
  - **Kamera:** fail statik OSM, ≤35 m dari laluan.
  - Jika laporan atau rekod kemalangan gagal dimuat, kad memaparkan "Sebahagian data tidak dapat dimuat".
- **Privasi:** hanya data awam dibaca. Laluan dan lokasi tidak dihantar atau disimpan (pertanyaan menggunakan kotak sempadan sahaja). Halaman Privasi tidak berubah.
- **Belum ada (fasa seterusnya, perlu kelulusan):**
  - amaran cuaca ikut daerah;
  - suara atau notifikasi untuk amaran cuaca semasa navigasi;
  - data rasmi: JPS, JKR, NADMA (ketersediaan API perlu disemak dahulu);
  - laluan mengelak jalan ditutup;
  - pengukuran (berapa kali kad dipaparkan atau dibuka).
- **Belum diuji di telefon sebenar.**

**Kod:**
- `web/src/utils/routeRisk.ts`: `statesAlongRoute`, `assessRouteRisk`, `routeBounds`
- `web/src/hooks/useRouteRisk.ts`
- `web/src/components/navigation/RouteRiskCard.tsx`
- `RoutePanel.tsx`
- `services/reportsService.ts` (`fetchActiveReportsIn`)
- Ujian: `utils/routeRisk.test.ts`

## Safety & Alert Fasa 2: Peringatan kawasan (30 Nov 2026)
Keputusan pemilik (30 Nov 2026): data daripada akhbar, laman web dan media sosial boleh digunakan walaupun tidak tepat, asalkan ia dipaparkan sebagai **peringatan anggaran** bersama sumber, dan pengguna boleh mengesahkannya.
- **Admin → Peringatan:**
  - borang: jenis, tajuk BM/EN, lokasi ("lat, lng" atau pautan Google Maps), jejari 0.1–20 km, sumber, pautan, tarikh sumber, bilangan kejadian, maut, tarikh tamat (pilihan) dan nota;
  - senarai semua peringatan, dengan butang sorok/papar dan padam;
  - hanya sumber awam. Jangan masukkan nama mangsa, nombor plat atau gambar.
- **Jenis:** kawasan kerap kemalangan, kejadian dilaporkan, jalan ditutup, kawasan banjir, tanah runtuh, kerja jalan.
- **Kad Risiko laluan:**
  - laluan yang melalui kawasan itu (titik laluan dalam jejari, atau garis laluan memotong bulatan) menunjukkan "N kawasan peringatan";
  - butirannya: jenis, tajuk, "anggaran, X km dari mula", bilangan kejadian, kes maut, sumber (pautan) dan tarikh;
  - butang **"Masih berlaku? Ya / Tidak"**.
  - **Tahap:** jalan ditutup dan tanah runtuh = **tinggi**; jenis lain = **berhati-hati**, kerana lokasinya anggaran.
- **Semasa navigasi:**
  - banner kuning "Kawasan kerap kemalangan · 1.2 km" (atau "anda di kawasan ini");
  - getaran, dan suara sekali ~700 m sebelum masuk: "Peringatan: kawasan kerap kemalangan di hadapan, Lebuhraya Karak. Pandu berhati-hati.";
  - selepas keluar dari kawasan, soalan "Tadi melalui: … Masih berlaku? Ya / Tidak" dipaparkan selama 20 s.
- **Pengesahan pengguna:**
  - satu undi bagi setiap akaun bagi setiap peringatan; boleh ditukar;
  - hanya jumlah yang awam;
  - **5 "Tidak" atau lebih, dan melebihi dua kali bilangan "Ya"**, menyorok peringatan itu sehingga admin memaparkannya semula.
- **Pangkalan data:** migrasi `20261214000000_area_alerts.sql` (tambahan sahaja):
  - `area_alerts`: orang awam boleh baca yang aktif dan belum tamat; hanya admin (2FA) boleh menulis; kaunter hanya ditulis oleh trigger;
  - `area_alert_votes`: RLS, baca undi sendiri sahaja; `anon` tiada akses; pengguna yang disekat tidak boleh mengundi;
  - ujian tempatan: `scripts/safety/area_alerts_local_test.sql` (11/11 lulus pada Supabase tempatan).
- **Privasi:** halaman Privasi menyebut pengesahan "Masih berlaku?" sebagai kandungan yang anda kongsi (tarikh 30 Nov 2026). Laluan dan lokasi tidak dihantar.

**Kod:**
- `services/areaAlertsService.ts`
- `lib/areaAlertKinds.ts`
- `utils/routeRisk.ts` (`areasOnRoute`)
- `hooks/useAreaAlertsNav.ts`
- `components/areaAlerts/AreaAlertVote.tsx`, `AreaAlertBanner.tsx`
- `components/admin/AreaAlertsPanel.tsx`
- `RouteRiskCard.tsx`, `NavigationHud.tsx`
- Ujian: `routeRisk.test.ts`, `areaAlertKinds.test.ts`

## Komuniti

- **Carian yang belajar:** hasil yang namanya ada semua perkataan ditaip keluar dulu; sinonim tempatan terbina (ktm → stesen ktmb, lrt/mrt → stesen, hosp → hospital, rnr → r&r, masjid → mosque) dicuba bila hasil teratas tak padan, kemudian OpenStreetMap.
- **Kod jalan Malaysia:** carian kenal kod kawasan/jalan dalam teks (cth. "Jalan **P9C**/1", "SS **2**/24", "USJ 1"; bukan "No 12" atau "Lot 1234"). Hasil yang menyebut kod itu (nama atau alamat) diletak dahulu; jalan dari OpenStreetMap yang **tidak** menyebut kod itu dibuang (dulu "Jalan P9C/1" memberi "Jalan KLIA 1" 40 km jauh di atas). Jika jalan kecil ("Jalan P9C/1") tiada dalam peta, **jalan induk** ("Jalan P9C") dicari dan diletak paling atas supaya pengguna sampai ke kawasan yang betul.
- **Cari alamat dengan AI** (log masuk, 10 sehari, `LOCATE_DAILY_LIMIT`): butang dalam panel carian ("Cari alamat dengan AI" bila tiada hasil; "Cari dengan AI" di bawah hasil). Server `POST /api/assistant/locate`: **Claude Sonnet 5.5** dengan **carian web Anthropic** (`web_search_20260209`, ≤3 carian, **domain Google disekat**: google.com, google.com.my, goo.gl, g.page, g.co), kemudian `search_place` (carian JalanGo sendiri) dan `report_location`. **Tiada anggaran** (permintaan pemilik: pin yang salah menghantar pemandu ke tempat salah): pin + butang Arah **hanya jika tepat** (hasil carian kita ialah alamat/premis itu sendiri). Jika tidak, hanya **kawasan** dalam teks ("Kawasan: Presint 9, Putrajaya · Lokasi tepat tak dapat dipastikan, jadi JalanGo tak meneka") dengan cadangan minta lokasi WhatsApp/Google Maps (tampal pautan) atau tanda sendiri. AI tak boleh reka koordinat; pautan sumber web dipaparkan.
- **Cadangan tempat** (jadual `place_suggestions`, admin lulus): selepas carian AI, "Betul, cadangkan untuk carian ini" (jenis **redirect**: teks sahaja, carian itu → teks carian mercu tanda; tiada data Mapbox disimpan) atau "Tanda lokasi tepat di peta" (jenis **pin**: pengguna gerakkan pin sendiri dalam pemilih lokasi; jika bermula dari mercu tanda AI, pin **mesti dialihkan** dulu). Had 20 cadangan sehari. Admin → Carian → "Cadangan tempat": Lulus (pin → Tempat JalanGo dengan kata kunci carian itu; redirect → carian dipin) atau Tolak; carian gagal yang sama ditanda selesai.
- **Pengesahan komuniti (Fasa 1):** cadangan pin dihantar melalui RPC `submit_place_suggestion`: (1) **semakan automatik** — nama jalan (jalan/lorong/persiaran…) mesti dipin **di atas jalan** yang dilukis peta (semakan dalam pemilih lokasi, peta vektor sahaja), teks sama dalam 300 m yang masih menunggu/diluluskan ditolak ("sudah dicadangkan"); (2) **"Ditanda di lokasi"** — jika lokasi GPS penghantar (ketepatan ≤100 m) dalam 150 m dari pin, cadangan ditanda `at_location` (lokasi tidak disimpan; insert terus tak boleh menipu tanda ini); (3) **"Betul ini …?"** — kad di peta (log masuk, bukan semasa navigasi) untuk pin yang menunggu dalam 1 km (bukan milik sendiri, belum diundi, tidak dipertikai); undi Betul/Salah hanya diterima dari dalam **300 m** pin, satu undi seorang (`place_suggestion_votes`); **lulus automatik** bila 📍 + 2 Betul, atau 3 Betul, tanpa Salah → terus jadi Tempat JalanGo; **2 Salah = dipertikai** (tak ditanya lagi, tunggu admin). "Tak pasti" = langkau (diingat dalam peranti). Admin nampak 📍, ✓/✗ dan dipertikai.
- **Carian pintar (AI):** bila carian tiada hasil, app tunggu ~0.9 s selepas berhenti menaip, kemudian minta server cuba lagi dengan `ai=1`: model kecil **Claude Haiku 5.5** (effort rendah, output berstruktur) tulis semula teks (ejaan, singkatan jln/tmn/kg/sek/sa/pj/ktm, buang "dekat/kat/area") kepada ≤3 carian, dan server cari setiap satu di Mapbox/OSM sehingga ada hasil. Paparan: "Tiada padanan tepat. Mencuba carian pintar…" kemudian "Tiada hasil untuk “sek7 sa”. Carian pintar menunjukkan hasil untuk **“Seksyen 7 Shah Alam”**". AI hanya menulis semula teks: **tempat sentiasa dari carian biasa, bukan dari AI**. Hanya teks dihantar (tiada lokasi/akaun). Cache 24 jam (2000 carian), had 400 panggilan sejam, timeout 4 s, tiada cuba semula; gagal = hasil kosong macam biasa. Carian yang dibetulkan AI tetap dikira dalam Admin → Carian dengan nota "AI: …" supaya boleh dijadikan sinonim. Mati jika `ANTHROPIC_API_KEY` tiada di Netlify.
- **Pembantu perjalanan (AI):** dalam panel carian, "✨ Rancang perjalanan dengan AI" (dan "Tanya pembantu AI" bila carian tiada hasil). Tanya dalam BM/English, cth. "Esok 7 pagi ke KLIA, paling murah?". Server (`/api/assistant`) guna **Claude Sonnet 5.5** (effort rendah, fallback pelayan bila model enggan) dengan alat JalanGo sendiri: `search_place` (carian kita + carian pintar), `plan_public_transport` (perancang RAPTOR: KTM/ETS, LRT/MRT, Monorel, BRT, KLIA Ekspres/Transit, bas; boleh masa bertolak kemudian), `drive_estimate` (Mapbox trafik + minyak RON95 semasa + anggaran tol; parking tidak termasuk), `taxi_estimate` (Grab kasar). AI wajib guna alat untuk setiap masa/harga/tempat; jawapan pendek (~120 patah), syor jelas. Tempat yang disebut dalam jawapan dapat butang **"Arah ke …"** (rancang laluan terus, termasuk tab Awam). **Log masuk wajib**, **20 soalan sehari** setiap akaun (`ASSISTANT_DAILY_LIMIT`, kaunter `hit_rate_limit` dengan kunci HMAC), 6 permintaan seminit setiap IP. Perbualan tidak disimpan di server (app hantar ≤8 mesej terkini); lokasi dibundarkan ~100 m. Maks 6 pusingan alat / ~20 s. Tiada semasa navigasi. Mati jika `ANTHROPIC_API_KEY` tiada.
- **Soalan dalam kotak carian:** bila teks yang ditaip nampak seperti soalan (ada "?", atau ≥4 perkataan dengan kata seperti nak/cara/paling/best/murah/berapa/bila/how/cheapest; `utils/questionLike.ts`), baris **"✨ Tanya pembantu AI: “…”"** muncul paling atas hasil carian; tekan → pembantu dibuka dan soalan terus dihantar (selepas log masuk). Pembantu tiada data ulasan/rating: untuk "paling best/sedap" ia beritahu dengan jujur, tanya kawasan/jenis atau nama, dan tawarkan rancang perjalanan ke situ.
  - **"Tak jumpa?"** dalam hasil carian (butang **Laporkan**): pengguna tulis apa yang dicari, keterangan, dan boleh tampal pautan Google Maps (lokasi dibaca dari pautan, boleh terus ke sana).
  - **Admin → Carian:** carian yang dilaporkan, tiada hasil, atau tiada yang ditekan, paling banyak dahulu (nombor merah bila dilaporkan atau tiada hasil ≥ 3 kali). Betulkan tanpa kod: **Pin hasil yang betul** (cari semula, pilih; hanya nama dan teks carian disimpan, tempat dicari semula setiap kali kerana hasil Mapbox tidak boleh disimpan), **Tambah tempat** (pautan Google Maps yang ada koordinat / "lat, lng"; hanya nama, alamat, koordinat disimpan), **Sinonim** (satu perkataan → 1–3 gantian), **Dah okey**, **Abai**. Senarai pembetulan aktif boleh dimatikan.
  - Tempat JalanGo keluar paling atas dengan tanda **Disahkan**. Peraturan dimuat semula setiap 5 minit.
  - Privasi: hanya teks carian dan kiraan, tanpa akaun, IP atau lokasi; dipadam 90 hari selepas kali terakhir dicari.
- **Laporan jalan raya:** kemalangan, sesak, **Polis** (speed trap / peronda), **Sekatan jalan (SJR)**, jalan ditutup, bahaya, banjir, kenderaan rosak, kerja jalan dan kamera AWAS. Polis dan SJR luput selepas 2 jam (kecuali disahkan semula), dan diumumkan dengan suara bila di laluan hadapan. Pengguna boleh undi "masih ada / dah tiada".
  - **Kemas kini live (Supabase Realtime)** hanya dilanggan bila peta ada di skrin, iaitu dalam tab app (Peta, Teroka, Laporan, Simpan, Profil…). Halaman tanpa peta (`/home`, `/privacy`, `/terms`, `/admin`, `/live/…`) tidak membuka saluran laporan. Bila kembali ke peta, kawasan dimuat semula supaya laporan yang berubah semasa di halaman lain tidak terlepas (Realtime-1, `ReportsContext.tsx`). Langganan bergantung pada **shell peta** (`mapShell`, diset oleh `MapView` bila di-mount), bukan pada gaya Mapbox berjaya dimuat. Jadi jika Mapbox gagal, laporan live dan amaran di laluan masih berfungsi (Realtime-1.1).
- **Jalan pintas komuniti:** laluan pendek (≤60 km) yang dikongsi dari sejarah perjalanan.
- **Laluan komuniti:** laluan jauh alternatif untuk elak jem, contohnya ke Kelantan melalui Gua Musang. Termasuk laluan yang masuk semula ke jalan utama di tengah perjalanan, seperti Kuala Pilah → exit Gambang (`web/src/components/communityRoutes/`).
- **Tempat disyorkan komuniti.**

## Bas (Fasa 2b)

- **Bas dalam tab Awam:** Rapid KL (bas bandar), bas pengantara MRT (T-xxx), **Rapid Penang** dan **myBAS Johor Bahru**, digabung dengan tren/LRT/MRT. Perancang boleh guna bas sebagai batu pertama/terakhir ke stesen (cth. Kota Damansara: bas 780 → MRT → LRT ke KLCC) atau bas sahaja (Komtar → Batu Ferringhi: bas 101; JB Sentral → Skudai: bas J31).
- **Data harian:** fungsi berjadual Netlify `transit-build` (2:00 pagi waktu Malaysia) muat turun 6 jadual GTFS dari data.gov.my, bina rangkaian dan simpan **snapshot ringkas** (~0.7 MB gzip, dari ~50 MB) dalam Supabase Storage (bucket peribadi `transit`). API muat snapshot dalam ~0.2 s. Jika snapshot tiada atau > 36 jam, API guna tren + LRT/MRT sahaja (dimuat terus).
- **Paparan:** lencana "Bas 780", "Bas T117" (warna laluan atau hijau gelap), nota "bayar dalam bas (tunai atau kad, ikut operator)", tambang anggaran.
- Nama perhentian dibersihkan daripada kod ("KL1117 LRT Bangsar" → "LRT Bangsar"; "SS15 …" kekal).
- Rapid Kuantan tiada di data.gov.my (404).

## Pengangkutan awam: LRT, MRT, Monorel, BRT + KTMB (Fasa 2a)

- **Tab Memandu | Awam** dalam panel laluan untuk destinasi ≥ 2 km (dahulu "Tren", ≥ 30 km).
- **Rangkaian:** jadual rasmi GTFS dari data.gov.my: KTMB (ETS, Intercity, Komuter, Shuttle) + **Rapid KL rel** (LRT Ampang, Sri Petaling, Kelana Jaya, Shah Alam; MRT Kajang, Putrajaya; Monorel; BRT Sunway). Jadual "setiap X minit" (frequencies) dikembangkan ke setiap perjalanan. Dimuat dan disimpan 6 jam di server; jika satu sumber gagal, yang lain tetap berfungsi.
- **Perancang (RAPTOR):** sehingga 4 kenderaan (3 kali tukar). **Tukar laluan dengan berjalan kaki** antara stesen dalam 450 m (cth. KL Sentral KTM ↔ LRT ↔ Monorel, Pasar Seni LRT ↔ MRT), sekurang-kurangnya 2 minit. Ke stesen: jalan kaki jika ada stesen dalam 1.2 km; jika tiada, Grab/teksi ke 6 stesen terdekat. ETS/Intercity: 10 minit di platform. Pilihan: yang paling awal sampai, yang kurang tukar, dan tren utama seterusnya (bukan sekadar LRT lain ke ETS yang sama), keluar selewat mungkin (tiada tunggu sejam di stesen), + yang paling murah.
- **Tambang anggaran:** Rapid KL rel dikira **sekali** merentas laluan (ikut jarak); ETS/Intercity/Komuter ikut jarak. Dilabel anggaran.
- **Paparan:** lencana warna laluan (LRT KJL, MRT PYL, ETS…), langkah demi langkah termasuk "Jalan kaki ke … untuk tukar laluan", "tap kad Touch 'n Go atau kad bank" untuk Rapid/Komuter, butang tiket KTMB/12Go hanya untuk ETS/Intercity. Peta melukis setiap laluan ikut warna dan jalan kaki bertukar sebagai garis putus-putus.
- **API:** `GET /api/transit/plan?from=&to=` (lama `/api/transit/train` kekal).
- Belum: bas Rapid KL, bas pengantara MRT, Rapid Penang, myBAS JB (Fasa 2b; data besar). Rapid Kuantan tiada di data.gov.my.

## Tren antara bandar (Fasa 1)

- **Tab Memandu | Tren** dalam panel laluan, untuk destinasi ≥ 30 km (garis lurus).
- **Jadual rasmi KTMB** (GTFS dari data.gov.my, dikemas kini setiap hari): ETS (JB Sentral–Padang Besar), Intercity (Shuttle Timur, Ekspres Rakyat Timuran), Komuter dan Shuttle Tebrau. Server muat jadual dan simpan 6 jam (`/api/transit/train`).
- **Pilihan tren:** stesen dalam 40 km dari lokasi dan destinasi, tren terus atau 1 tukar (masa tukar ≥ 10 min, tunggu ≤ 4 jam), dalam 24 jam akan datang: 3 yang paling awal sampai + 1 yang paling murah (jika lebih murah). Setiap pilihan: masa keluar rumah (perjalanan ke stesen + 10 min di platform), Grab/teksi atau jalan kaki ke/dari stesen (anggaran masa dan kos), stesen, masa, jarak dan anggaran tambang.
- **Perbandingan kos sehala (anggaran):** kereta = minyak (RON95 BUDI95 semasa, 7 L/100 km; motosikal 3 L/100 km) + tol (~RM0.10/km jika laluan bertol; motosikal RM0) + **parking** di destinasi (jadual kadar harian pusat bandar, percuma di luar) × bilangan hari. Tren = tambang × bilangan orang + Grab/teksi ke/dari stesen (dikongsi). Pilihan **Orang** (1–4) dan **Hari di sana** (1, 2, 3, 5). Mesej: "Naik tren jimat sekurang-kurangnya RMx", "Kos lebih kurang sama" atau "memandu lebih murah".
- **Tambang ialah anggaran** (data terbuka tiada tambang; KTMB guna Tambang Fleksi). Dilabel jelas di skrin.
- **Beli tiket (Pilihan A):** butang "Beli tiket di KTMB" ke laman rasmi KTMB (online.ktmb.com.my) untuk ETS/Intercity/Shuttle. Komuter: tap kad Touch 'n Go. **Pilihan B:** butang kedua **"Beli melalui 12Go"** (pautan affiliate ke halaman laluan 12Go, cth. kuala-lumpur → ipoh; stesen lain ke halaman KTM 12Go) muncul bila `VITE_TWELVEGO_ID` diset di Netlify, dengan notis "rakan JalanGo, kami mungkin dapat komisen; harga mungkin berbeza dari KTMB". Butang KTMB rasmi sentiasa ada. Terma (BM/EN) menyebut pautan affiliate.
- **Ke stesen:** jika pilihan itu jalan kaki ke stesen, butang **"Jalan kaki ke stesen"** kira **laluan pejalan kaki** (Mapbox walking: lorong, lintasan dan jejantas; tiada tol, trafik atau arah kenderaan; anggaran demo 4.5 km/j). Mod jalan kaki tanpa "Elak tol", tab Awam, jalan pintas pemandu atau data trafik tanpa nama, dan kongsi lokasi tidak lapor "jem" kerana berjalan perlahan. Jika perlu Grab/teksi, butang "Arah ke stesen" kira laluan memandu.
- **KLIA Ekspres & KLIA Transit (ERL):** ERL tiada GTFS terbuka, jadi jadual dibina dalam kod (`server/src/services/transit/erl.ts`) ikut corak perkhidmatan ERL: Transit KL Sentral → BTS 7 min → Putrajaya & Cyberjaya 19 → Salak Tinggi 28 → KLIA T1 35 → KLIA T2 39 (arah balik T2 → KL Sentral 39); Ekspres KL Sentral → T1 28 → T2 31 tanpa henti. Kekerapan: hari bekerja 06:00–09:00 & 16:00–22:00 setiap 15 min, selain itu Ekspres 20 min / Transit 30 min; hujung minggu Ekspres 20 / Transit 30. Ekspres 05:00–23:00, Transit 05:00–00:00 (anggaran, bukan jadual rasmi; nota di bawah pilihan). Tambang ikut jadual ERL mengikut pasangan stesen (cth. KL Sentral–Salak Tinggi RM18.30, KL Sentral–KLIA RM55); **mulai 1 Jan 2027 jadual baharu** (RM21.60, RM65…); pasangan yang tiada dalam jadual semasa dianggar (julat). T1↔T2 RM2. Bayar dengan tap kad Touch 'n Go/kad bank. Bersambung dengan LRT/MRT/KTM di KL Sentral, BTS dan Putrajaya Sentral (jalan kaki ≤450 m). Kemas kini `erl.ts` bila ERL ubah jadual atau tambang.
- **Ikut perjalanan (Mula):** butang **"Mula ikut perjalanan"** pada pilihan Awam. Panel di bawah peta tunjuk langkah semasa (jalan kaki ke stesen → naik → tukar → jalan kaki ke destinasi), "N hentian lagi ke X", masa tiba, dan senarai langkah (tekan mana-mana langkah untuk betulkan). Kedudukan ikut **GPS** bila tepat (≤150 m, dalam 400 m dari landasan; ikon satelit hijau) dan ikut **jadual** bila tiada isyarat (terowong). Naik tren lebih awal/lewat: lompat ke laluan yang betul bila GPS tunjuk. **Amaran turun:** bunyi + getar (20 saat, butang OK) **satu stesen sebelum** turun: "Turun di stesen seterusnya: X · tukar ke … / ini perhentian terakhir"; tanpa GPS, satu hentian (1–4 min) sebelum waktu tiba. Tiada amaran untuk stesen yang sudah lepas. Skrin kekal hidup. Perjalanan disimpan dalam peranti (diteruskan selepas muat semula; tamat dengan X, auto padam beberapa jam selepas tiba); tiada data dihantar. Peta lukis laluan tren itu.
- **Susunan tab Awam (28 Nov 2026, audit UI):** pilihan perjalanan (masa, laluan, tambang) dipaparkan **dahulu**; perbandingan kos kini satu baris **"Banding kos: kereta ~RM… · awam ~RM…"** dengan keputusan ringkas, dibuka bila ditekan (pilihan Orang dan Hari di sana dalam dua baris berasingan, butang 40 px). Bila tren/bas pertama lebih 3 jam lagi (lewat malam), kotak **"Tiada tren atau bas lagi buat masa ini · Paling awal: <stesen>, esok 06:00 (dalam 6 j 49 min)"** di atas. "Elak tol" disembunyikan dalam tab Awam. Tambang ditulis sama di semua tempat ("RM56–RM58.90"). Jarak bawah 1 km dalam meter; destinasi di stesen itu sendiri: "Destinasi betul-betul di stesen ini" (bukan "0 km"). Panel ikut perjalanan: "Bas BTG1 bertolak 06:00 (dalam 6 j 50 min)" (bukan "Tren/bas … 417 min lagi"), ikon tapak kaki untuk semua langkah jalan kaki, dan senarai langkah pudar di hujung supaya jelas ia boleh diskrol.
- **Di peta:** pilihan tren yang dibuka (atau yang pertama) dilukis: setiap tren ikut warna laluannya (ETS kuning, Komuter merah/biru…), garis putus-putus untuk Grab/jalan kaki ke dan dari stesen, dan bulatan stesen dengan nama. Laluan kereta disorok semasa tab Tren dibuka, dan peta dizum ke perjalanan itu.
- **Laju:** pilihan tren diminta sebaik laluan jauh dirancang (sebelum tab Tren ditekan) dan diingat 3 minit di telefon dan di server. Pengiraan di server dioptimumkan (kira-kira 20–70 ms selepas jadual dimuat).
- Belum: LRT/MRT/bas (Fasa 2), masa tren secara langsung.

## Balasan maklum balas dalam app

Permintaan pemilik (Nov 2026), selepas maklum balas pengguna pertama: admin boleh membalas mesej "Hantar maklum balas", dan pengirim membacanya terus dalam JalanGo.
- **Admin → Mesej:** setiap mesej ada kotak "Send reply". Balasan boleh disunting, dan status "seen" atau "not seen yet" dipaparkan. Mesej yang dibalas ditandakan selesai, dan setiap balasan direkodkan dalam `admin_actions`.
- **Pengguna:** kad "JalanGo membalas maklum balas anda" dipaparkan pada skrin peta (tak dipaparkan semasa memandu atau semasa perjalanan tren/bas). Tekan kad itu untuk lihat mesej asal dan balasan, kemudian "Terima kasih" untuk tandakan sudah dibaca. App menyemak semula bila dibuka kembali, paling kerap sekali setiap 10 minit.
- **Tanpa log masuk pun boleh:** semasa menghantar maklum balas, telefon membuat satu kod rawak (`jalango:feedback-code`). Server hanya menyimpan SHA-256 kod itu (`device_token_hash`). Balasan dipaparkan pada telefon yang sama.
- **Had:** mesej yang dihantar sebelum ciri ini wujud, tanpa akaun, tak boleh dibalas dalam app. Balas melalui maklumat hubungan yang ditinggalkan pengirim.

**Pangkalan data:** migrasi `20261129000000_feedback_replies.sql` (tambahan sahaja): lajur `reply`, `replied_at`, `replied_by`, `reply_seen_at`, `device_token_hash`; fungsi `admin_reply_feedback` (admin sahaja), `my_feedback_replies` dan `mark_feedback_reply_seen` (hanya untuk mesej sendiri, sama ada mengikut akaun atau kod peranti).

**Kod:** `web/src/components/feedback/FeedbackReplyCard.tsx`, `web/src/services/feedbackReplyService.ts`, `FeedbackReplyBox` dalam `web/src/pages/AdminPage.tsx`, `server/src/routes/account.ts` (`replyToken`).

## Kedai serbaneka sepanjang laluan

Permintaan pemilik (Nov 2026): kategori baharu **Kedai serbaneka** (KK Mart, 99 Speedmart, 7-Eleven, CU, emart24, FamilyMart, myNEWS dan lain-lain) dalam senarai "Sepanjang laluan" dan dalam cip "Singgah di laluan" pada sheet perjalanan. Kedai dalam lingkungan 1.5 km dari laluan dipaparkan, dengan pin hijau teal di peta dan butang **Singgah**.
- **Sumber:** kategori Mapbox `convenience_store`. Semakan carian live menunjukkan KK Mart, 99 Speedmart, 7-Eleven, CU Mart, emart24, FamilyMart dan myNEWS dikategorikan "convenience store" dalam Mapbox. Jika kategori itu tiada hasil, carian teks "convenience store" digunakan.
- **Had:** sesetengah cawangan dikategorikan lain dalam Mapbox (contohnya "grocery"), jadi mungkin tak semua cawangan muncul.

## Warna laluan ke tempat singgah

Permintaan pemilik (Nov 2026): bila pengguna menambah tempat singgah dalam perjalanan (contohnya "Singgah: Surau R&R Seremban"), **garisan ungu baharu dilukis di atas garisan biru**, dari kedudukan sekarang hingga tempat singgah. Ungu ialah warna banner "Singgah". Garisan biru kekal penuh hingga ke destinasi.
- Garisan ungu lebih nipis daripada laluan, supaya tepi biru kelihatan di kiri dan kanannya. Warna kesesakan (oren/merah) juga masih kelihatan di tepi itu.
- Sebaik pemandu sampai di tempat singgah, atau menekan "Batal", garisan ungu hilang.
- Tempat singgah diletakkan pada laluan dengan unjuran ke garisan laluan (dalam lingkungan 150 m), kerana laluan memang melaluinya sebagai titik *via*.

**Kod:** `routeFeatures()` dan `STOP_VIOLET` dalam `web/src/components/map/RouteLayer.tsx`. Ujian: `RouteLayer.test.ts`.

## Chat konvoi

Permintaan pemilik (Nov 2026): ahli konvoi boleh berbual sesama sendiri.
- **Butang chat** (ikon mesej ungu dengan bilangan mesej belum dibaca) di sebelah pil "Konvoi · N kereta". Butang ini ada di skrin peta dan semasa navigasi.
- **Mesej pantas, selamat semasa memandu:** 👍 OK, ⛽ Singgah minyak, 🍽️ Singgah makan, 🚻 Singgah R&R, 🐢 Perlahan sikit, ✋ Tunggu saya, ⚠️ Ada bahaya, 🏁 Dah sampai. Butang minyak, makan, R&R dan bahaya turut menghantar **kedudukan pengirim**. Kedudukan ini dipaparkan sebagai pin emoji (dalam warna ahli) di peta semua ahli selama 1 jam, dan sebagai "Lihat di peta" dalam chat.
- **Taip mesej** hanya bila kenderaan berhenti (bawah ~11 km/j), atau bila pengguna menekan "Saya penumpang". Semasa bergerak, chat hanya menunjukkan butang pantas.
- **Mesej masuk:** banner pendek ("Ali: ⚠️ Ada bahaya") selama 9 saat, getaran, dan **dibaca dengan suara** jika suara dihidupkan. Mesej pantas dibaca dalam bahasa pendengar.
- **Privasi dan kawalan:** hanya ahli konvoi yang masih dalam konvoi boleh membaca dan menghantar. Ahli yang keluar atau dibuang, akaun yang disekat dan orang luar ditolak. Had mesej ialah 300 aksara, 8 mesej seminit dan 300 sehari bagi setiap orang. **Mesej dipadam bila ketua menamatkan konvoi.** Konvoi yang luput (12 jam) terus disembunyikan, dan mesejnya disapu pada penghantaran seterusnya, kerana tiada penjadual.
- **Masa nyata:** Supabase Realtime, dengan semakan setiap 20 saat sebagai sandaran.

**Pangkalan data:** migrasi `20261130000000_convoy_chat.sql` (tambahan sahaja): jadual `convoy_messages` (RLS: ahli konvoi aktif sahaja), fungsi `send_convoy_message`, dan trigger `convoys_after_end` yang memadam chat bila konvoi ditamatkan.

**Kod:** `web/src/contexts/ConvoyChatContext.tsx`, `web/src/services/convoyChatService.ts`, `web/src/components/convoy/ConvoyChatSheet.tsx`, `ConvoyMessagePins.tsx`, `ConvoyBanner.tsx`, `web/src/utils/convoyChat.ts`. Ujian: `convoyChat.test.ts`.

## Perkongsian

- **Butang Kongsi:** WhatsApp, Facebook, Instagram, Telegram, X, Threads, SMS, Email, Salin, dan menu kongsi telefon (`web/src/components/share/ShareSheet.tsx`).
- **Kongsi JalanGo:** kad di bahagian atas Profil.
- **Kongsi lokasi live:** dengan mod Driver (kenderaan, plat, WhatsApp, hentian seterusnya).
- **Amaran "Dah sampai" untuk yang menunggu (halaman `/live/...`):** butang **"Beritahu saya bila sampai"**. Tekan sekali (pelayar perlukan satu tekanan untuk benarkan bunyi): bunyi dibuka dan skrin dikekalkan hidup (Wake Lock).
  - **Sampai** bila kereta ≤ 150 m dari sasaran, atau bila perkongsian "sehingga sampai" tamat dengan kedudukan terakhir ≤ 300 m (navigasi pemandu tamat di destinasi).
  - **Sasaran:** destinasi pemandu (lalai), atau **"Beritahu bila dekat dengan saya"**: lokasi orang yang menunggu, hanya dalam telefonnya (tidak dihantar).
  - **Bila sampai:** bip berulang (3 nada) setiap 2.5 s hingga 30 s + getar (Android; iPhone tak sokong getar web) + banner hijau "… dah sampai!" + tajuk tab "🟢 … dah sampai!". Butang **Hentikan bunyi**; banner yang ditutup tidak muncul lagi.
  - Tanpa menekan butang: banner tetap muncul, tanpa bunyi. Pautan yang sudah tamat sebelum dibuka tidak dikira "sampai".
  - Had: tiada bunyi bila telefon dikunci atau halaman ditutup (notifikasi push = Fasa 2, KIV).
- **Status trafik untuk yang menunggu (halaman `/live/...`):**
  - **Kesesakan:** bila pemandu (sedang navigasi) bergerak bawah 15 km/j lebih 2 minit, dan bukan dalam 600 m dari destinasi, penerima nampak banner kuning *"… dalam kesesakan lalu lintas sejak 3:12 ptg · mungkin lewat ~X min"* dan tajuk tab *"🟡 … dalam kesesakan"*. Hilang selepas 30 saat atas 25 km/j (tak berkelip di lampu isyarat).
  - **Anggaran sampai yang jujur:** *"Anggaran sampai 3:45 ptg (~25 min lagi)"* + label *"lewat ~X min"* (≥ 3 min) berbanding anggaran di awal perjalanan. App pemandu semak semula trafik (laluan Mapbox dengan trafik) setiap 5 minit semasa berkongsi; anggaran tidak pernah lebih awal daripada baki laluan.
  - **Bunyi:** jika penerima tekan "Beritahu saya bila sampai", satu bunyi pendek + getar bila status bertukar ke kesesakan. Hanya bila halaman terbuka (notifikasi push = Fasa 2).
  - Data: `slow_since`, `eta_delay_s` dalam perkongsian; dipadam bila perkongsian dihentikan (`get_live_share_v3`).
- **Kongsi lokasi ini:** pin sekali, bukan live.
- **Pautan tempat JalanGo:** "Kongsi tempat ini" dan "Kongsi lokasi ini" menghantar pautan JalanGo (`/?tempat=lat,lng&n=nama&a=alamat`), bukan Google Maps. Penerima buka JalanGo dengan tempat itu terpilih di peta, terus boleh tekan Arah. Setiap pautan yang dikongsi membawa orang baru ke JalanGo.
- **Konvoi:** kereta dan motosikal.
- **Kad pratonton link:** tag Open Graph dan `web/public/og-image.jpg`.

## Laman utama awam (/home) dan SEO asas (Fasa 1, Sprint 2A)

Keputusan pemilik (Nov 2026): laman utama pemasaran di **`/home`**. **`/` kekal sebagai peta dan navigasi**, supaya app yang dipasang (`start_url: "/"`), pautan tempat `/?tempat=…` dan jemputan konvoi `/convoy/KOD` tidak terjejas.

- **Laman utama** untuk dua kumpulan pembaca, pengguna dan pemilik bisnes (BM/EN, ikut tetapan bahasa app):
  - **Hero** dengan butang "Buka peta" (`/`) dan "Daftar bisnes" (`/business`).
  - **Di jalan raya:** panduan suara BM, laporan komuniti, elak jem, minyak/tol/R&R, konvoi, pengangkutan awam.
  - **Cari tempat:** Hotel & homestay (`/sewa?jenis=homestay`), Tempat menarik (`/explore`), Makan (`/sewa?jenis=food`), Kereta sewa & pengangkutan (`/sewa?jenis=car_rental`), dan pintu masuk "Sewa & Makan" (`/sewa`).
  - **Untuk pemilik bisnes:** faedah dan 4 langkah pendaftaran. Butang membawa ke **pendaftaran sedia ada** (`/business`); tiada sistem pendaftaran baharu. Kategori sekarang dinyatakan dengan jujur: homestay, kereta sewa, makan. Hotel, tarikan dan aktiviti "sedang dirancang".
  - **Tentang JalanGo:** pengetahuan tempatan, komuniti, privasi.
  - **Sokong JalanGo:** ruang letak sahaja ("Pilihan sumbangan akan datang"), dengan butang Kongsi JalanGo dan Maklum balas. **Tiada bayaran.**
- **Profil** ada pautan "Tentang JalanGo" ke `/home`. Tiada pautan baharu dalam peta atau semasa navigasi.
- **Satu alamat laman (`VITE_SITE_URL`):** digunakan untuk pautan kongsi, URL canonical, `og:url`/`og:image` dalam `index.html`, `robots.txt`, `sitemap.xml` dan teks "Buka … di telefon". Server menggunakan `SITE_URL` (atau `VITE_SITE_URL`). Lalai: `https://jalango.netlify.app`. Untuk pindah ke domain baharu, tetapkan satu pemboleh ubah itu.
- **SEO:**
  - `robots.txt` dan `sitemap.xml` dijana semasa build daripada satu senarai (`web/src/lib/sitePaths.ts`). Sitemap: `/home`, `/`, `/sewa`, `/explore`, `/privacy`, `/terms`. Robots menyekat `/admin`, `/api/`, `/live/`, `/business/listings/`, `/profile` dan `/saved`.
  - **Tajuk dan deskripsi** untuk setiap halaman utama (`usePageMeta`), dan **URL canonical** untuk halaman awam.
  - Halaman peribadi (`/profile`, `/saved`, `/admin`, lokasi live, sunting listing, 404) diberi `noindex`.
  - **Had:** ini SPA, jadi meta ditetapkan dalam pelayar. Google membacanya, tetapi pratonton WhatsApp/Facebook masih menggunakan kad lalai dalam `index.html`. Pratonton per halaman dirancang untuk sprint kemudian.
- **Service worker:** shell luar talian kini hanya dikemas kini oleh respons HTML. Membuka `/robots.txt` atau `/sitemap.xml` dalam app tak lagi menimpa shell itu.

**Kod:** `web/src/pages/HomePage.tsx`, `web/src/hooks/usePageMeta.ts`, `web/src/lib/site.ts`, `web/src/lib/sitePaths.ts`, plugin `siteFiles` dalam `web/vite.config.ts`, `config.siteUrl` dalam `server/src/config.ts`. Ujian: `web/src/lib/site.test.ts`.

## Penjejakan pertumbuhan (Fasa 1, Sprint 3)

Diluluskan pemilik selepas Laporan Impak Migrasi (Nov 2026). Matlamatnya: tahu **dari mana pengguna datang**, **saluran mana membawa pengguna sebenar**, dan **saluran mana menghasilkan pendaftaran bisnes**. Ini bukan kiraan page view.

- **Sumber kedatangan pertama:**
  - Direkod **sekali** bagi setiap peranti baharu, menggunakan ID rawak yang sama seperti kiraan aktif harian (`jalango:device-id`): tiada akaun, IP atau lokasi.
  - Urutan pengelasan (`web/src/utils/attribution.ts`): tag UTM, kemudian ID klik iklan (`gclid`/`ttclid`/`fbclid`, dibaca untuk tentukan saluran, **tak disimpan**), kemudian domain laman perujuk. Jika tiada isyarat, ia dikira "direct".
  - Yang disimpan: saluran (senarai tetap), medium, kempen, domain perujuk dan halaman pertama.
  - Peranti yang sudah wujud sebelum ciri ini **tidak** direkod, kerana lawatan pertama mereka tidak diketahui.
- **Pautan kongsi JalanGo** kini membawa `utm_source=<platform>&utm_medium=share`. Tanpa ini, WhatsApp tidak dapat dikesan kerana ia tidak menghantar perujuk.
- **Penukaran (conversion):**
  - **Daftar akaun** dan **daftar bisnes** dikira sekali bagi setiap akaun, hanya jika akaun atau bisnes itu dicipta dalam 24 jam terakhir.
  - Ia dikreditkan kepada saluran peranti yang mendaftar.
  - Yang disimpan hanya **jumlah harian bagi setiap saluran**. Tiada pautan antara peranti dan akaun.
- **"Pengguna sebenar":** peranti yang membuka JalanGo pada sekurang-kurangnya 2 hari berbeza dalam 14 hari pertamanya. Kadar hanya dikira untuk peranti berumur ≥14 hari.
- **Admin → Pertumbuhan** (admin sahaja, 2FA):
  - julat 7, 30 atau 90 hari;
  - untuk setiap saluran: peranti baharu, pengguna sebenar, kadar kembali, daftar akaun, daftar bisnes;
  - jadual kempen; kempen dengan <5 peranti digabung dalam "(lain-lain)";
  - tiada data individu.
- **Profil → Privasi → "Kira peranti ini dalam statistik"** (hidup secara lalai). Bila dimatikan, kiraan harian dan penjejakan pertumbuhan dihentikan untuk peranti ini.
- **Simpanan:**
  - data peranti (`device_attribution`) dan juga `app_activity` yang sedia ada: **13 bulan**;
  - jumlah harian tanpa ID (`growth_conversions`): **36 bulan**.
  - Disapu semasa peranti baharu direkod, kerana tiada penjadual.
- **Pangkalan data:** migrasi `20261201000000_growth_tracking.sql`, tambahan sahaja:
  - jadual `device_attribution`, `growth_conversions` dan `growth_counted` (dipadam bersama akaun);
  - fungsi `record_attribution` (anon, had 5,000 peranti baharu sehari), `record_conversion` (log masuk) dan `admin_growth` (admin).
  - Jadual `users` dan `operators` serta trigger mereka **tidak disentuh**.

**Pautan promosi siap guna** (tukar `kempen` ikut kempen sebenar; huruf kecil, nombor, `-` atau `_`):

| Saluran | Pautan |
|---|---|
| WhatsApp (status / kumpulan / broadcast) | `https://jalango.netlify.app/home?utm_source=whatsapp&utm_medium=broadcast&utm_campaign=kempen` |
| TikTok (bio) | `https://jalango.netlify.app/home?utm_source=tiktok&utm_medium=bio` |
| TikTok (video / komen) | `https://jalango.netlify.app/home?utm_source=tiktok&utm_medium=social&utm_campaign=kempen` |
| Instagram (bio) | `https://jalango.netlify.app/home?utm_source=instagram&utm_medium=bio` |
| Facebook (hantaran) | `https://jalango.netlify.app/home?utm_source=facebook&utm_medium=social&utm_campaign=kempen` |
| Telegram | `https://jalango.netlify.app/home?utm_source=telegram&utm_medium=broadcast&utm_campaign=kempen` |
| Ajak bisnes mendaftar | `https://jalango.netlify.app/business?utm_source=whatsapp&utm_medium=broadcast&utm_campaign=bisnes` |
| Iklan berbayar | `utm_medium=paid` (Google, Facebook dan TikTok juga menambah ID klik sendiri) |

**Kod:** `web/src/utils/attribution.ts` (pengelasan, `withUtm`), `web/src/lib/activity.ts` (`recordFirstVisit`, `recordConversion`, `statsOptedOut`), `web/src/services/growthService.ts`, `web/src/components/admin/GrowthPanel.tsx`. Ujian: `attribution.test.ts`, `shareLinks.test.ts`, `growthService.test.ts`, serta ujian PGlite untuk migrasi (24 semakan).

## Admin → POI (POI-2A, data ujian sahaja)

Keputusan pemilik (Nov 2026): skrin semakan dan aliran kerja POI Intelligence Engine dibina **selari** dengan POI-1. **Migrasi dan data sebenar menunggu POI-1** (liputan OSM Kuala Langat) dan **POI-2B**.

- **Tab Admin → "POI (ujian)":** admin sahaja, perlu 2FA.
- **Banner "DATA UJIAN" sentiasa dipaparkan.** Semua rekod rekaan, nama bermula "Contoh", tersebar secara rawak di sekitar Kuala Langat. **Bukan data OSM sebenar, bukan premis sebenar, dan tiada apa disimpan.** Semua tindakan hilang bila halaman dimuat semula. Butang "Set semula" mengembalikan data ujian asal.
- **Semakan:**
  - Penapis kategori (8 kategori pilot), isu dan status.
  - Rekod disusun dari kualiti paling rendah.
  - **Butiran rekod:** peta kecil dengan pin merah untuk rekod, dan pin biru untuk POI sedia ada yang mungkin pendua. Turut dipaparkan: koordinat (pautan ke osm.org), sumber, alamat, telefon dan skor kualiti.
  - **Tindakan:** Lulus (boleh tukar nama dan kategori), Tolak (dengan sebab), dan Gabung dengan pendua (POI sedia ada dikekalkan; hanya alamat atau telefon yang kosong diisi).
- **Peraturan keselamatan:** rekod tanpa nama, koordinat di luar kawasan, atau **nama generik** ("Surau", "Kedai") tidak boleh diluluskan. Nama generik perlu diganti dengan nama sebenar dahulu. Rekod yang sudah diputuskan, atau daripada larian yang sudah di-rollback, tidak boleh diputuskan semula.
- **Larian import:**
  - kiraan setiap larian: diterima, lulus automatik, diluluskan, semakan, pendua, digabung, ditolak;
  - larian "Ditahan" (contohnya akan menyembunyikan > 5% POI aktif);
  - **Rollback larian** dengan pengesahan: perubahan dikembalikan dari yang terbaru, dan rekodnya ditutup.
- **Metrik kualiti:** POI aktif, baki semakan (dan tarikh larian tertua), % lulus automatik, % ditolak, % pendua, % ada alamat atau telefon, dan pecahan setiap kategori.
- **Log audit:** lulus, tolak, gabung, tukar nama, tukar kategori dan rollback, dengan masa dan pelaku. Dalam POI-2B, log ini akan ke `admin_actions`.
- **Seni bina:**
  - Skrin bercakap dengan `poiAdminService`. Sekarang pelaksanaannya ujian dalam memori.
  - POI-2B menukarnya kepada fungsi Supabase dengan bentuk yang sama, jadi skrin tidak perlu diubah.
  - Peraturan keputusan berada dalam fungsi tulen yang diuji.
  - **Data ujian tidak digunakan untuk keputusan indeks, prestasi carian atau kapasiti pangkalan data.**

**Kod:** `web/src/utils/poiReview.ts` (peraturan, diuji dalam `poiReview.test.ts`), `web/src/services/poiAdminService.ts` (antara muka dan pelaksanaan ujian, diuji dalam `poiAdminService.test.ts`), `web/src/components/admin/poi/` (`PoiPanel`, `PoiMapPreview`, `mockPoiData`).

## Enjin POI: pangkalan data (POI-2B, migrasi sahaja)

Pemilik meluluskan reka bentuk POI-2B dan mengarahkan "migrate" (23 Nov 2026), selepas audit 50 sampel OSM sebenar Kuala Langat. Migrasi `20261202000000_poi_engine.sql` (aditif). **Belum ada import, carian awam atau paparan kepada pengguna.** Skrin Admin → POI masih menggunakan data ujian sehingga PR seterusnya.

- **Jadual:** `poi_sources` (OSM, ODbL), `poi_import_runs` (URL, MD5 dan tarikh ekstrak setiap larian), `poi_staging` (90 hari), `pois` (**data OSM sahaja**), `poi_changes` (2 tahun, untuk audit dan rollback), `poi_links` (pautan ke tempat JalanGo, tidak digabung) dan `poi_feedback` (pengesahan komuniti; UI dalam POI-3).
- **Klasifikasi petempatan** (keputusan pemilik): `city` = Bandar, `town` = Pekan, `village` = Kampung, `hamlet` = Penempatan kecil, `suburb`/`quarter`/`neighbourhood` = Bandar (taman/pinggir). Tag asal OSM disimpan dalam `osm_place_tag`.
- **Dikunci:** RLS, tiada akses terus untuk `anon`/`authenticated`. Import melalui service role sahaja (`poi_start_run`, `poi_ingest` ≤ 500 baris, `poi_process_run`). Admin dengan 2FA: `admin_poi_state`, `poi_review`, `poi_merge`, `poi_rollback_run`, `poi_release_run`.
- **Peraturan dalam pangkalan data:**
  - Lulus memerlukan nama, dan nama generik perlu ditukar dahulu.
  - Data OSM lebih 5 tahun tanpa `check_date` ditanda "perlu pengesahan" (kualiti −10).
  - Larian **ditahan** jika akan menyembunyikan > 5% atau mengubah > 20% POI aktif.
  - POI yang hilang daripada OSM disembunyikan (`missing`), bukan dipadam.
  - Rollback mengembalikan perubahan dari yang terbaru.
- **Komuniti (`poi_submit_feedback`):** satu jawapan seorang bagi setiap jenis, 30 sehari. "Masih beroperasi" atau "sudah tutup" daripada 2 orang **dalam 300 m** (tanpa jawapan bertentangan) mengemas kini status. **Lokasi tidak disimpan.** Dipadam bersama akaun. Halaman Privasi dikemas kini bila UI dilancarkan (POI-3).
- **Ujian:** PGlite, 33 semakan (akses, import, proses, tahan, rollback, semakan admin, komuniti, indeks trigram).

### Import dan Admin → POI (POI-2B-2)

- **Peraturan import** (`server/src/poi/rules.ts`, daripada audit 50 sampel): satu rekod setiap objek OSM; dalam sekolah/kolej/kem/pejabat kerajaan → **ditolak** (`institusi`), kecuali tarikan/tempat bersejarah → semakan (cth. Istana Bandar Jugra dalam kawasan sekolah); tanpa nama → ditolak sehingga bernama, **kecuali masjid/surau tanpa nama → semakan** supaya admin boleh menamakannya (keputusan pemilik 23 Nov; lulus tetap memerlukan nama); luar daerah → ditolak; nama generik, kategori meragukan ("Gallery", "Alat ganti"…) dan rawatan alternatif → **semakan**; stesen minyak tanpa nama lokasi → "jenama + `branch`" (cth. "BHPetrol Seri Cheeding"); masjid/surau hanya daripada nama (selain itu "ibadah"); data lebih 5 tahun tanpa `check_date` → diterima dengan tanda; pendua = nama + kategori sama dalam **100 m** (keputusan pemilik 25 Nov; dahulu 50 m), **kecuali** `branch` berbeza (cawangan rangkaian). Perkataan jenis tempat (klinik, farmasi, restoran…) **tidak** dibuang semasa membanding nama, jadi "U.N.I. Klinik" dan "U.n.i. Farmasi" kekal dua tempat. Petempatan ikut keputusan pemilik; tiada petempatan dalam 3 km = kosong (bukan "luar"). Diuji dengan kes sebenar audit.
- **Workflow "POI import (Kuala Langat)"** (`.github/workflows/poi-import.yml`): **manual sahaja**, **mod kering secara lalai** (tiada apa dihantar; hasil sebagai artifact 90 hari). Muat turun Geofabrik dengan MD5 dan cubaan terhad, berhenti jika sempadan rasmi Kuala Langat tiada dalam OSM. Hantar ke pangkalan data hanya bila pilihan "send" dihidupkan.
- **Endpoint `/api/poi/*`** (server): token berasingan `POI_INGEST_TOKEN` (≥ 32 aksara, bukan kunci service role), **dimatikan** kecuali `POI_IMPORT_ENABLED=true`. Wilayah dan sumber terhad (Kuala Langat, Geofabrik), setiap baris disahkan, maksimum 500 baris setiap kelompok, had kadar.
- **Admin → POI** kini membaca **data sebenar** daripada pangkalan data (`admin_poi_state`, `poi_review`, `poi_merge`, `poi_rollback_run`; admin dengan 2FA). Nota sumber "© penyumbang OpenStreetMap, ODbL" dipaparkan. Kiraan larian dan metrik dikira oleh pangkalan data. Tanpa Supabase (pembangunan tempatan) skrin kekal menggunakan data ujian berlabel.

### Pembaikan selepas import pertama (POI-2B-3)

Import pertama Kuala Langat (23 Nov 2026): 494 POI live, 22 diluluskan admin, 13 ditolak. Audit selepas semakan menemui 4 masalah, yang dibaiki di sini. Migrasi `20261203000000_poi_review_fixes.sql` (aditif: jadual baharu `poi_decisions`, dua lajur baharu pada `pois`, fungsi baharu; lima fungsi sedia ada diganti dengan tandatangan dan kebenaran yang sama).

- **Keputusan admin diingati** (`poi_decisions`, satu baris setiap objek OSM, tidak dipadam selepas 90 hari): import seterusnya membawa keputusan lulus/tolak/gabung ke larian baharu, jadi rekod yang sudah disemak **tidak masuk semula** ke barisan. Rekod hanya kembali ke barisan bila objek OSM itu berubah (versi baharu). Kiraan larian ada `carried`. Rollback larian memadam keputusan larian itu.
- **Nama generik:** "Surau" yang dibiarkan tidak berubah dalam kotak nama tidak lagi boleh diluluskan (sebelum ini kotak yang sudah terisi dianggap nama baharu). Nama baharu juga tidak boleh generik.
- **Tab "POI live"** (Admin → POI): cari POI live (nama atau `node/123`), **tukar nama/kategori** (`poi_rename`), **sembunyi** dengan sebab (`poi_set_hidden`, contohnya pendua) dan **papar semula**. Nama/kategori yang ditetapkan admin dan sembunyi oleh admin **dikekalkan** oleh import seterusnya (`admin_override`, `hidden_by_admin`); POI yang disembunyikan oleh rollback kembali bila diimport semula. Setiap tindakan direkod dalam `poi_changes` dan `admin_actions`, dan dipaparkan dalam Log audit.
- **Butang Gabung untuk pendua:** rekod pendua kini dipautkan ke POI live yang diulanginya (kategori sama dalam 100 m, nama sama diutamakan).

### Carian POI JalanGo (POI-3)

- **Carian** kini turut mencari pangkalan data POI JalanGo (data OpenStreetMap, perintis Kuala Langat) **bersama Mapbox**, tanpa pendua. Fungsi `search_pois` (migrasi `20261204000000_poi_search.sql`, aditif) hanya dipanggil oleh pelayan JalanGo (service role), hanya POI aktif (tidak termasuk tempat yang dilaporkan tutup oleh 2 orang berdekatan), maksimum 20.
- **Dua jenis carian:** nama ("Restoran K2", ejaan hampir pun dijumpai) atau **jenis + tempat** ("bengkel banting", "surau", "masjid jenjarom", "kedai makan dekat morib"); terdekat dahulu bila lokasi diketahui. Carian jenis menyenaraikan POI JalanGo dahulu; carian nama meletakkan 2 POI terbaik dahulu. Carian nama hanya menyimpan tempat yang ada perkataan khusus carian itu (contohnya "k2" dalam "restoran k2"), supaya restoran lain yang cuma serupa ejaan tidak ikut keluar; jika tiada yang sepadan (salah eja), ejaan hampir dikekalkan.
- **Susunan carian nama (28 Nov 2026, audit UI):** POI JalanGo hanya diletakkan di atas hasil Mapbox jika namanya memuatkan **semua** perkataan khusus carian, sebagai perkataan penuh (perkataan pendek mesti sama tepat: "kl" bukan "Klang"). Sebelum ini "KL Sentral" menyenaraikan "Perodua Sentral" (Banting) di tempat pertama. POI lain tetap dipaparkan, selepas Mapbox, yang paling banyak perkataan sepadan dahulu.
- **Selamat:** dimatikan kecuali `POI_SEARCH_ENABLED=true` (Netlify). Carian POI bermula serentak dengan Mapbox; selepas Mapbox menjawab, ia ditunggu paling lama **0.3 saat** lagi (pelayan API di AS, pangkalan data di rantau lain: 0.3–0.7 s dilihat dalam production). Jika lambat atau ralat, hasil Mapbox dipaparkan seperti biasa.
- **Atribusi:** "Sebahagian data © penyumbang OpenStreetMap" di bawah hasil carian, dan "Data © penyumbang OpenStreetMap (ODbL)" pada kad tempat. Halaman Privasi dikemas kini (25 Nov 2026).

### Semakan komuniti pada POI (POI-3b)

- **Kad tempat POI JalanGo** (hasil carian dengan id `poi:`): bahagian **"Betul ke maklumat ni?"** dengan butang **Masih beroperasi**, **Sudah tutup terus**, **Lokasi salah** dan **Cadang nama**. Log masuk sahaja; had 30 jawapan sehari; satu jawapan seorang bagi setiap jenis. Lencana "Disahkan komuniti" atau "Data lama, perlu disahkan".
- **Automatik:** "Masih beroperasi" atau "Sudah tutup terus" daripada **3 orang, sekurang-kurangnya seorang dalam 300 m** (yang lain boleh penduduk kawasan, lihat "Kawasan saya"; sejak 28 Nov, dahulu 2 orang dalam 300 m) (tanpa jawapan bertentangan) mengemas kini status. Tempat yang dilaporkan tutup **tidak lagi muncul dalam carian**.
- **Admin → POI → "Maklum balas"** (`admin_poi_feedback`, `poi_feedback_resolve`; migrasi `20261205000000_poi_feedback.sql`, aditif): jawapan dikumpul ikut tempat dan jenis, dengan bilangan orang, berapa yang berdekatan dan nama dicadangkan. **Akaun pengguna tidak dipaparkan.** Betulkan dengan tab POI live (tukar nama / sembunyi), kemudian **Terima** atau **Abaikan**.
- **Privasi:** hanya akaun dan jawapan disimpan; lokasi digunakan untuk semakan 300 m sahaja dan tidak disimpan. Halaman Privasi dikemas kini.


### Import mingguan (POI-4)

- **Jadual:** workflow "POI import (Kuala Langat)" kini ada jadual mingguan (Ahad 03:41 waktu Malaysia) yang terus menghantar ke pangkalan data, **tetapi hanya berjalan bila pembolehubah repo `POI_SCHEDULE_ENABLED` = `true`**. Tanpanya, run berjadual dilangkau. Pemilik menghidupkannya selepas 2–3 run manual yang baik. Run manual kekal seperti biasa (lalai: mod kering).
- **Hilang 2 kali berturut-turut** (migrasi `20261206000000_poi_weekly.sql`, aditif): POI live yang tiada dalam satu import **tidak lagi terus disembunyikan**; ia dikira (`missing_runs`) dan hanya ditanda `missing` bila tiada dalam 2 import berturut-turut. Bila ia muncul semula, kiraan bermula semula. Peraturan tahan (> 5% disembunyikan atau > 20% berubah) kini mengira POI yang benar-benar akan disembunyikan; kiraan run ada `absent_once`.
- **Pemantauan:** setiap run menulis ringkasan (baris, lulus automatik, semakan, ditolak, pendua, keputusan dibawa, akan disembunyikan, akan berubah) dalam *Summary* GitHub Actions. Run yang **ditahan** menjadikan workflow **gagal**, jadi GitHub menghantar notifikasi kepada pemilik; semak di Admin → POI → Larian import.
- **Kos:** import menggunakan GitHub Actions dan beberapa panggilan API (~4 setiap run), bukan deploy Netlify.

### Selangor (POI-5, pilihan B pemilik)

- **Dry-run** (workflow "POI import", pilihan wilayah `selangor`): 15,183 rekod, 13,381 lulus automatik (88%), laporan ikut daerah dan 50 sampel untuk audit (`scripts/poi/region-report.mjs`).
- **Pilihan B:** tempat Selangor masuk ke carian dengan label **"Belum disahkan"** (juga untuk Kuala Langat) sehingga pengguna berdekatan mengesahkannya. Kad tempat memaparkan lencana yang sama.
- **"Adakah … di sini?"** (kad di peta, log masuk sahaja): bila pengguna **berhenti** (bukan navigasi, kelajuan < ~11 km/j, GPS ≤ 100 m), app bertanya tentang tempat belum disahkan dalam 500 m: **Ya, ada / Sudah tiada / Lokasi salah / Tak pasti**. Menjawab perlu dalam 300 m. 2 orang berdekatan bersetuju = disahkan atau dilaporkan tutup. Tak pasti/langkau diingat dalam peranti. Lokasi tidak disimpan.
- **Import** (migrasi `20261207000000_poi_selangor.sql`, aditif): proses dalam satu pernyataan set (~13,000 baris; ~1.7 s dalam ujian), wilayah ikut larian (POI Kuala Langat menjadi milik Selangor), larian Kuala Langat ditolak selepas Selangor diimport, baris staging lulus automatik disimpan 14 hari (bukan 90) untuk jimat storan. API menerima `kuala-langat` dan `selangor` sahaja. Import Selangor sebenar menunggu "GO" pemilik.

### Pengesahan komuniti dan "Kawasan saya" (keputusan pemilik 28 Nov)

- **Siapa dikira:** jawapan **di lokasi** (dalam 300 m semasa menjawab) atau daripada **penduduk kawasan** (tempat itu dalam 1.5 km dari salah satu "Kawasan saya" pengguna). Jawapan dari tempat lain disimpan tetapi tidak dikira.
- **Peraturan:** keputusan perlukan **3 orang berbeza** memberi jawapan yang sama, **sekurang-kurangnya seorang di lokasi**, tanpa jawapan dikira yang bertentangan. Kad tempat memaparkan **"Disahkan oleh N orang"**.
- **"Kawasan saya"** (Profil): sehingga 5 kawasan (Rumah, Tempat kerja, Rumah ibu bapa, Rumah mentua, Lain-lain) dari lokasi semasa atau tempat disimpan. **Disimpan dalam telefon sahaja**; kawasan dihantar dibundarkan ~1 km semasa bertanya/menjawab dan tidak disimpan. Butang **"Bantu sahkan tempat di kawasan saya"** memaparkan soalan sekitar kawasan itu (dari mana-mana).
- **Rekod menunggu semakan** (migrasi `20261209000000_poi_queue_answers.sql`): soalan **nama** (masjid/surau tanpa nama, nama generik), **kategori** ("Adakah X sebuah klinik?") atau **orang awam boleh masuk?** (dalam institusi, admin memutuskan). Pendua tidak ditanya. 3 × nama yang sama → lulus dengan nama itu (dilindungi daripada import, "Disahkan komuniti"); 3 × kategori ya → lulus; 3 × tidak → tolak; 3 × tiada di sini → tolak. Jawapan bertentangan menunggu admin.
- **POI live:** "Masih beroperasi"/"Sudah tutup terus" ikut peraturan 3 orang yang sama (`poi_submit_feedback_v2`; fungsi lama memanggilnya).
- **Kad di peta** (bila berhenti): tempat belum disahkan dahulu, kemudian rekod menunggu semakan dalam 500 m.
- **Admin → POI → Semakan:** jawapan komuniti pada rekod (nama dan bilangan, ya/tidak, tiada; berapa di lokasi / penduduk kawasan), tanpa nama pengguna; nama paling kerap diisi dahulu.
- Had 30 jawapan sehari (semua jenis). Privasi dan Terma dikemas kini (sumbangan nama diterbitkan di bawah ODbL).

### "Sekitar sini" (fasa 1)

- **Kad di peta** bila pengguna berhenti (bukan navigasi) dan tiada soalan pengesahan berdekatan: **"Nak tahu apa ada sekitar sini?"** dengan **Tempat makan** / **Tempat menarik**. Paling kerap sekali sehari bagi setiap kawasan ~1 km; **"Jangan tanya lagi"** mematikannya (dalam telefon).
- **Senarai** (`/api/geo/around`, fungsi `places_around`, migrasi `20261210000000_places_around.sql`, pelayan sahaja): data JalanGo sahaja dalam 3 km: **cadangan komuniti** dahulu ("Disyorkan N orang"), kemudian tempat **"Disahkan N orang"**, kemudian yang terdekat. Tempat dilaporkan tutup tidak dipaparkan. Percuma (tiada panggilan Mapbox atau AI). **Tiada rating atau ulasan**, dan tiada yang direka.
- **"Tanya pembantu AI"** (log masuk): pembantu kini ada alat `places_around`, dan hanya menyebut apa yang JalanGo tahu (disyorkan / disahkan N orang); tidak menggelar tempat "sedap"/"popular" dan tidak mereka rating, harga atau waktu buka.
- **Label lebih jelas:** "Masih beroperasi" / "Sudah tutup terus" (bukan "Masih buka", yang boleh disangka "buka sekarang").
- **Tidak bertindih dengan kad tempat (29 Nov):** kad soalan "Adakah … di sini?" dan "Nak tahu apa ada sekitar sini?" disembunyikan bila kad tempat, laporan atau jalan pintas sedang dibuka, dan muncul semula selepas kad itu ditutup (dahulu kad itu menutup tajuk kad tempat di telefon).

## Privasi: ID akaun tidak didedahkan (P0, langkah 1: M1 + app)

**Masalah (Privacy Review 29 Nov 2026):** `user_id` pengarang boleh dibaca tanpa log masuk pada laporan jalan raya, undi, tempat komuniti, rekod kemalangan, jalan pintas, laluan komuniti dan listing. Melalui `listings` + `listing_operators_v2`, ID itu boleh dikaitkan dengan nama dan telefon bisnes.

**Langkah 1 (PR ini, migrasi `20261211000000_privacy_m1.sql`, aditif):**
- **Baca melalui view tanpa `user_id`:** `traffic_reports_public`, `community_places_public`, `accident_records_public` (tanpa `photo_path`, dengan `has_photo`), `shortcuts_public`, `community_routes_public`.
  - Semua view `security_invoker`: RLS jadual asal tetap terpakai kepada pemanggil.
  - `is_mine` dikira oleh fungsi satu baris SECURITY DEFINER (`report_is_mine` dll.) yang hanya menjawab "milik saya?" untuk `auth.uid()`; tiada `user_id` masuk atau keluar.
- **App:** semua bacaan menggunakan view dan `is_mine` (kad laporan, "masih ada?", bendera salah guna, tempat, jalan pintas, laluan, kemalangan). Tulis (lapor, undi, padam) kekal pada jadual asal di bawah RLS.
- **Realtime:** app tidak lagi melanggan baris `traffic_reports`. Jadual `report_events` (`id, report_id, op, changed_at`, tiada `user_id`; dipangkas 1 hari) diisi oleh trigger, dan app membaca laporan yang berubah melalui view.
- **Gambar awam melalui proksi API:** `GET /api/media/listing-photo/:photoId` dan `/api/media/accident-photo/:recordId` (`server/src/routes/media.ts`, `services/media.ts`).
  - Server bertanya kepada `public.media_public_path` (service role sahaja): gambar diluluskan, listing live, pengendali diluluskan (atau rekod kemalangan aktif).
  - Bait distream dari bucket private; tiada URL bertandatangan, redirect atau laluan dalam respons.
  - Diluluskan: `Cache-Control: public, max-age=3600` + cache bersama Netlify (`durable`, 1 jam; pilihan B pemilik 29 Nov: gambar lebih pantas, gambar yang ditarik balik hilang dalam ≤1 jam). Semua penolakan: 404 seragam dengan `no-store`. Log hanya jenis dan status.
  - Fungsi Netlify menghantar `image/jpeg` dan `image/webp` dalam base64 (`server/src/lib/serverless.ts`); tanpanya bait rosak.
- **Pemilik dan admin:** laluan gambar melalui `my_listing_photo_paths`, `my_accident_photo_paths` dan `admin_media_paths` (`is_admin()`), kemudian URL bertandatangan seperti dahulu.
- **Muat naik baharu tanpa ID akaun dalam laluan:**
  - `listing/<listing_id>/<uuid>.jpg` (polisi Storage menyemak listing milik pemanggil);
  - `accident/<uuid>.jpg` (trigger menyemak `storage.objects.owner_id` = pemanggil).
  - Fail lama kekal di laluan lama (pemindahan = P1).

**Langkah 2 (migrasi `20261212000000_privacy_m2.sql`, dijalankan atas arahan pemilik 29 Nov 2026, ~1 jam selepas langkah 1 live):** migrasi M2 menarik balik SELECT pada `user_id` (dan `path`/`photo_path`); `report_confirmations` hanya undi sendiri; `traffic_reports` dan `report_confirmations` keluar daripada penerbitan Realtime; polisi gambar awam terus ke Storage dibuang. Halaman Privasi: nama, email dan ID akaun tidak boleh dibaca bersama kandungan; undi hanya jumlah. **Undur:** `supabase/rollback/20261212000000_privacy_m2_rollback.sql` (bukan migrasi; diuji tempatan, membuka semula akses lama, tiada data berubah).

**Ujian:**
- `server/src/routes/media.test.ts` (proksi), `server/src/lib/serverless.test.ts` (binari);
- `scripts/privacy/local-check.mjs` (Supabase tempatan: REST, RLS, Storage, Realtime, peranan `anon`/A/B/admin/service_role).

## Privasi P1: gambar lama dipindah dari folder ID akaun (29 Nov 2026)

- 10 gambar listing lama di `<user_id>/…` dipindah ke `listing/<listing_id>/<uuid>.jpg`, supaya tiada laluan storan mengandungi ID akaun.
- **Migrasi `20261213000000_listing_photo_relocate.sql` (aditif):**
  - jadual `media_relocations` (service role sahaja);
  - `relocate_listing_photo` dan `mark_relocation_cleaned` (service role sahaja);
  - polisi Storage "read own listing files" (pemilik membaca fail dalam folder listingnya, kerana salinan oleh service role tiada pemilik Storage).
- **Edge Function sekali guna `relocate-listing-photos`** (token; jawapan kiraan sahaja):
  - `dry` → `copy` (salin fail, tukar laluan baris; fail lama kekal) → semak app → `cleanup` (padam fail lama hanya jika salinan baharu boleh dibaca);
  - selepas itu fungsi dideploy semula sebagai dimatikan.
- Status gambar dan listing tidak berubah (hash semakan listing tidak merangkumi gambar).

## Deploy dan versi live

- **Versi live:** setiap build menulis `/version.json` (commit dan masa build, daripada `COMMIT_REF` Netlify). Admin memaparkan "Versi app" di bawah halaman, dan pautan muat semula bila laman sudah ada versi lebih baharu.
- **Live check** (workflow GitHub, selepas setiap push ke `main`): menunggu sehingga `/version.json` menunjukkan commit itu (atau yang lebih baharu), paling lama 20 minit; gagal jika tidak, supaya pemilik diberitahu. Perubahan yang di-merge **belum dikira live** sehingga semakan ini lulus.
- **Jimat kredit Netlify:** build dilangkau bila tiada fail app berubah sejak build terakhir (hanya dokumen, migrasi, skrip import POI, workflow atau ujian). Deploy manual commit yang sama (contohnya selepas menukar pembolehubah Netlify) tetap dibina.

## Lain-lain

- **Gambar profil:** bila log masuk dengan Google/Facebook, halaman Profil memaparkan gambar profil akaun itu (dimuat terus daripada penyedia, tanpa referrer; tidak disalin oleh JalanGo). Jika tiada atau gagal dimuat, huruf pertama nama dipaparkan.

- **Harga minyak mingguan:** dari data.gov.my.
- **Tempat makan dan menarik sepanjang laluan.** Tab: Makan, Kafe, **Penginapan** (hotel dari kategori Mapbox + homestay ikut nama dalam ~8 km setiap titik; homestay disemak JalanGo di atas), Menarik, R&R, Minyak, EV.
  - **Nama pada pin:** 10 tempat terdekat di depan, serta kedai/homestay disemak JalanGo (tanda ✓) dan cadangan komuniti (⭐), supaya peta tidak sesak semasa memandu. Kedai makan disemak JalanGo tunjuk **Buka/Tutup** terus pada label.
  - **Tekan pin:** kad tunjuk nama, alamat dan jarak. Rating dan status buka/tutup Google **tidak dipaparkan** (syarat Google: tidak boleh bersama peta bukan Google). Butang **Review** membuka Google Maps sendiri. Gerai yang disemak JalanGo tunjuk status buka/tutup dari waktu operasi mereka.
- **Sejarah perjalanan:** dengan rating perjalanan.
- **Data trafik tanpa nama:** dengan persetujuan pengguna.
- **PWA:** boleh dipasang di skrin utama. Mod gelap/cerah. UI dalam BM/EN.
- **Pasang ke skrin utama:** popup "Pasang JalanGo" ikut jenis telefon dan pelayar.
  - Android Chrome: satu butang **Pasang**.
  - iPhone Safari: langkah dengan anak panah ke butang Kongsi di bawah.
  - iPhone Chrome (iOS 16.4+): anak panah ke ikon Kongsi di bar alamat (atas kanan). iOS lama: salin pautan, buka dalam Safari.
  - Dalam app lain (WhatsApp, Facebook, Threads, Instagram): Android dapat butang "Buka dalam Chrome"; iPhone dapat arahan buka dalam pelayar dan butang salin pautan.
  - Muncul sendiri selepas ~30 saat guna peta atau sejurus selepas sampai destinasi. Tak pernah semasa memandu atau bila sudah dipasang. "Nanti dulu" = tanya lagi selepas 3 hari; "Jangan tanya lagi" = berhenti terus.
  - Juga boleh dibuka dari kad di peta dan di halaman Profil.

## SEO untuk pelancaran (2 Dis 2026)
- **HTML statik bagi setiap halaman awam** dijana semasa build untuk `/home`, `/explore`, `/sewa`, `/business`, `/reports`, `/privacy` dan `/terms`. Setiap satu mempunyai tajuk, penerangan, `og:url` dan canonical sendiri, jadi Google dan pratonton WhatsApp/Facebook nampak halaman yang betul sebelum JavaScript berjalan. Teks diambil daripada satu jadual (`PAGE_TEXT` dalam `web/src/lib/sitePaths.ts`) yang juga digunakan oleh halaman itu sendiri.
- **Data berstruktur (JSON-LD):** `WebSite` dan `Organization` (nama JalanGo, logo, URL) supaya Google kenal jenama.
- **Tajuk `/`:** "JalanGo: navigasi untuk jalan Malaysia" (sebelum ini hanya "JalanGo").
- **Sitemap:** ditambah `/business`, `/reports` dan semua penyenaraian live `/sewa/<id>` (dibaca semasa build dengan kunci awam; jika gagal, build tetap berjaya tanpa penyenaraian).
- **Kelajuan:** halaman berpeta (layout app, demo ride, admin, paparan live, editor penyenaraian) dimuat bila dibuka sahaja. `/home`, `/privacy` dan `/terms` tidak lagi memuat turun pustaka peta (~1.9 MB); fail JavaScript utama turun daripada ~1.0 MB kepada ~0.35 MB.
- **Pengendali undang-undang:** JalanGo dikendalikan oleh **Circuit Tree Labs Services** (No. Pendaftaran SSM 202603106227 (JM1043289-W)), A-2-3AB, Ostia Bangi Business Avenue, 43650 Bandar Baru Bangi, Selangor. Dipaparkan di Dasar Privasi, Terma Penggunaan dan footer `/home`, serta dalam JSON-LD (`parentOrganization`). Disimpan dalam kod (`OPERATOR` dalam `web/src/lib/sitePaths.ts`), bukan lagi pemboleh ubah `VITE_LEGAL_OPERATOR`. Pendaftaran SSM sah sehingga 22 April 2027 (perlu diperbaharui).
- **JalanGo Ride di `/home`:** bahagian "JalanGo Ride · Beta — E-hailing & pengangkutan pelancong (akan datang)" menerangkan pindahan lapangan terbang, sewa pemandu ikut jam, banyak hentian dan rundingan harga, dengan label jelas bahawa ia demo (tiada perkhidmatan sebenar atau bayaran) dan pautan "Cuba demo". Penerangan SEO `/home` kini menyebut "demo e-hailing JalanGo Ride". `/demo/ride` kekal `noindex` (halaman app yang perlu log masuk); halaman pendaratan `/ride` untuk Google akan dibuat bila perkhidmatan sebenar berlesen dilancarkan.
- **Privasi dan Terma dalam HTML statik (2 Dis 2026):** kandungan penuh Dasar Privasi dan Terma Penggunaan (BM dan EN) kini dijana ke dalam `privacy.html` dan `terms.html` semasa build (`web/src/prerender/legal.tsx`). Tujuannya supaya pemeriksa yang tidak menjalankan JavaScript (pengesahan jenama Google OAuth) dan enjin carian dapat membaca teks penuh. Bila app dibuka, React menggantikannya dengan halaman interaktif. Jika langkah ini gagal, build tetap berjaya.
- **Seksyen baharu "Data daripada Google (Log masuk dengan Google)"** dalam Dasar Privasi menerangkan:
  - data yang diterima (nama, email, gambar profil, ID akaun) dan tujuannya;
  - data tidak dijual, tiada iklan dan tidak digunakan untuk latihan AI;
  - perkongsian (Supabase sahaja), tempoh simpanan dan cara pemadaman serta penarikan akses;
  - pematuhan *Google API Services User Data Policy* termasuk *Limited Use*.

## Alat pertumbuhan: kongsi selepas perjalanan, kad amaran, panduan musim (2 Dis 2026)
- **"Suka JalanGo? Kongsi dengan kawan"** pada kad "Anda telah sampai" (`components/share/ShareAfterTrip.tsx`, `utils/sharePrompt.ts`):
  - ditanya hanya selepas perjalanan ke-2 yang sampai, paling kerap sekali setiap 14 hari;
  - tidak ditanya lagi selepas pengguna kongsi atau tekan "Jangan tanya lagi";
  - kiraan disimpan dalam telefon sahaja (`localStorage` `jalango:share-prompt`), tiada apa dihantar ke server;
  - pautan dikongsi: `/home?utm_campaign=after_trip` (+ `utm_source=<platform>&utm_medium=share` seperti biasa).
- **Kad gambar amaran** (1080×1350, untuk WhatsApp, Facebook, Instagram): butang **"Kongsi amaran"** pada kad laporan, dan **"Kongsi"** pada setiap kawasan amaran dalam kad Risiko laluan.
  - Gambar dilukis dalam telefon (canvas, `components/share/shareCardImage.ts`); tiada muat naik. Logo JalanGo, jenis amaran, butiran (status banjir, keterangan, umur laporan, bilangan pengesahan / kejadian dan sumber), `jalango.my` dan penafian ("Laporan pengguna JalanGo, belum disahkan pihak berkuasa" / "Anggaran daripada sumber awam").
  - "Kongsi gambar" (menu kongsi telefon dengan fail) bila disokong, "Simpan gambar", atau kongsi pautan sahaja. Pautan membuka lokasi di JalanGo: `/?tempat=lat,lng&utm_campaign=report-card-<jenis>` / `area-card-<jenis>`.
  - **Semua jenis laporan boleh dikongsi, termasuk Polis dan Sekatan jalan raya (SJR)** (keputusan pemilik: memberi amaran kepada pemandu lain ialah tujuan JalanGo). Laporan polis/SJR tamat selepas 2 jam, dan kad menunjukkan umur laporan.
  - Teks kad dalam `utils/shareCard.ts` (ujian `shareCard.test.ts`).
- **Panduan musim** (halaman tanpa peta, BM/EN, dimuat bila dibuka):
  - **`/cuti-sekolah`**: bandingkan laluan dan tol, elak tol/lebuh raya, laluan komuniti, kad Risiko laluan, amaran suara (polis, SJR, kemalangan, banjir, AWAS), lapor dan sahkan, "Sepanjang laluan", konvoi, kongsi lokasi live, simpan laluan, tip keselamatan.
  - **`/banjir`**: laporan banjir boleh lalu / tak boleh lalu, laluan elak banjir, amaran MetMalaysia, cara bantu orang lain, kotak "Keselamatan dahulu" (jangan redah air banjir, data komuniti bukan amaran rasmi, 999, pautan Public InfoBanjir dan MetMalaysia).
  - Kandungan dalam `web/src/lib/guides.ts`; teks Melayu dijana ke dalam `cuti-sekolah.html` dan `banjir.html` semasa build (boleh dibaca tanpa JavaScript), tajuk/penerangan dalam `PAGE_TEXT`, dalam sitemap, dan dipautkan dari footer `/home`. Butang "Kongsi panduan ini" menambah `utm_campaign=<slug>`.
- Tiada perubahan pangkalan data atau server; tiada data baru dikumpul, jadi Dasar Privasi tidak berubah.

## JalanGo Ride rintis: R1 zon pickup dan R2 pendaftaran pemandu (2 Dis 2026)
Keputusan pemilik: rintis **pickup di KLIA, KLIA2, Cyberjaya dan Putrajaya sahaja**, destinasi di mana-mana, **20–30 pemandu**. Urusan syarikat dan lesen APAD diuruskan secara berasingan; perkhidmatan kekal **demo / akan datang** sehingga lesen diperoleh.

- **Migrasi `supabase/migrations/20261218000000_ride_pilot.sql` (aditif):**
  - `ride_settings` (satu baris): `live` (lalai **false**), `enforce_pickup_zones` (lalai true), `max_drivers` (lalai 30). Tiada akses terus; hanya melalui fungsi.
  - `ride_zones` (poligon `[[lat, lng], …]`) dengan 4 zon awal **anggaran** (KLIA T1, KLIA2, Cyberjaya, Putrajaya), boleh diubah di Admin. `ride_point_in_polygon`, `ride_pickup_zone`, `ride_pickup_allowed`.
  - `ride_pickup_points`: titik ambil bernama dalam zon (contohnya lorong e-hailing), diurus admin; titik mesti dalam zonnya. Tiada titik dimasukkan awal: admin tambah selepas sahkan di tapak.
  - `ride_pilot_public()` (tanpa log masuk): live, had zon, zon aktif dan titik ambil aktif. Tiada data peribadi.
  - **Penguatkuasaan:** trigger pada `ride_demo_quotes` dan `ride_demo_trips` menolak pickup di luar zon (`hint = outside_zone`) bila had zon hidup. Pelayan `/api/ride/quote` menyemak dahulu sebelum memanggil Mapbox (422 `outside_zone`).
  - `ride_driver_applications` + `ride_driver_documents` (RLS: pemohon sendiri dan admin 2FA sahaja; tiada akses `anon`). Sebarang perubahan oleh pemohon, termasuk dokumen baharu, menghantar permohonan untuk **disemak semula** dan pemandu yang diluluskan terus offline. Tarikh lesen/PSV/EVP/insurans/PUSPAKOM mesti belum tamat.
  - Bucket **peribadi** `driver-docs` (5 MB, JPEG/WebP/PDF), laluan `driver/<id permohonan>/<uuid>`: tiada ID akaun dalam laluan; polisi Storage menyemak permohonan milik pemanggil.
  - `admin_review_driver` (Lulus / Minta maklumat / Tolak / Gantung; nota wajib selain Lulus). Lulus ditolak jika dokumen wajib belum lengkap (IC, lesen, PSV, EVP, geran, insurans), ada tarikh tamat, atau had pemandu dicapai. Direkod dalam `admin_actions`.
  - **Bila `live` dihidupkan:** hanya pemandu diluluskan boleh online (`hint = not_approved`); kenderaan, plat dan kategori diambil daripada permohonan yang diluluskan; pemandu lain yang sedang online terus offline.
  - `admin_counts()` ditambah `drivers` (permohonan menunggu).
- **App:**
  - **`/pemandu`** (halaman ringan tanpa peta, sesuai untuk iklan pengambilan): penerangan rintis (label "AKAN DATANG · RINTIS", tiada janji pendapatan), borang pemandu, muat naik dokumen, status dan nota admin, serta "Tarik balik permohonan" (padam permohonan dan semua fail). Pautan dari bahagian JalanGo Ride di `/home`.
  - **Tempahan (`/demo/ride`):** jika titik ambil di luar zon, kotak amaran dan cadangan titik ambil; "Lihat harga" disekat dengan mesej yang sama.
  - **Admin → Ride rintis:** tab "Pemandu" (semakan dengan pautan dokumen sementara, tarikh tamat ditanda merah) dan "Zon & tetapan" (had zon, had pemandu, suis live dengan pengesahan "LESEN APAD", sunting bucu zon, tambah/ubah/padam titik ambil). Kiraan merah pada tab dan kad Admin di Profil.
  - Padam akaun: fail dokumen pemandu dipadam dari Storage dahulu (`removeDriverDocs` dalam `server/src/routes/account.ts`), kemudian akaun (baris dipadam secara cascade).
- **Privasi:** Dasar Privasi BM/EN ditambah bahagian pendaftaran pemandu dan tempoh simpanan.
- **Ujian:** `web/src/utils/pilotZones.test.ts`, `server/src/routes/account.test.ts`; ujian SQL tempatan (RLS, Storage, trigger zon, gating live, kelulusan) dijalankan pada Supabase tempatan.
- **Belum:** R3 tempahan sebenar (pemadanan, pembatalan), R4 bayaran, R5 keselamatan (SOS), R6 operasi admin, R7 app pemandu native.

## JalanGo Ride rintis: R3 tempahan sebenar (2 Dis 2026)
Keputusan pemilik: enjin harga memberi **harga cadangan**, penumpang dan pemandu boleh **berunding**, harga akhir ialah yang dipersetujui kedua-dua pihak, **JalanGo ambil 9%** (`ride_pricing_rules.commission_rate` = 0.09, sudah lalai), **tiada had jarak hantar**. App pemandu akan dibina untuk **Android dan iPhone** (R7).

Aliran tempahan dua telefon (sebut harga pelayan, rundingan, tawaran kepada pemandu terdekat satu demi satu, terima, tiba, PIN, mula, selesai, rating) sudah ada sejak demo. R3 menambah:
- **Mod rintis bila `ride_settings.live` dihidupkan:** label DEMO diganti "RINTIS", pemandu simulasi disorok, butang "Tempah" hanya untuk tempahan sebenar (log masuk + sebut harga pelayan), dan di skrin pemandu kenderaan diambil daripada permohonan yang diluluskan. Selagi live mati, semuanya kekal demo.
- **Pembatalan dengan sebab** (lajur `cancelled_by`, `cancel_reason` pada `ride_demo_trips`):
  - Penumpang (sebelum perjalanan bermula): tukar fikiran, pemandu terlalu lambat, titik ambil salah, dapat kenderaan lain, lain-lain (`ride_cancel_v2`).
  - Pemandu di titik ambil: **"Penumpang tidak muncul" hanya selepas menunggu 5 minit** (disemak di pelayan), atau penumpang minta batal, masalah kenderaan, rasa tidak selamat, lain-lain (`ride_driver_cancel`). Pemandu yang belum tiba masih boleh "Lepaskan" tempahan kepada pemandu lain.
  - Penumpang nampak siapa yang membatalkan (`ride_trip_outcome`).
- **Chat perjalanan** antara penumpang dan pemandu (`ride_trip_messages`, `ride_trip_send`, `ride_trip_messages_since`): butang pantas ("Saya di lorong e-hailing", "Jem sikit, lewat ~5 minit"…) dan teks ≤300 aksara, 40 mesej / 10 minit setiap pihak. Hanya dua pihak tempahan itu boleh baca, semasa tempahan berjalan dan 1 jam selepas tamat; tiada ID akaun. Dipadam bersama tempahan (30 hari).
- **Migrasi:** `supabase/migrations/20261219000000_ride_r3.sql` (aditif).
- **Kod:** `web/src/components/rideDemo/TripChat.tsx`, `CancelReasons.tsx`, `RideDemoPage.tsx`, `DriverDemoPage.tsx`, `RideDemoParts.tsx`, `services/rideDemoService.ts`.
- **Belum:** R4 bayaran (tunai dahulu, lejar komisen 9%, resit), R5 keselamatan (SOS), R6 operasi admin, R7 app pemandu Android dan iPhone (GPS latar belakang).

## Halaman gangguan perkhidmatan (3 Dis 2026)
Pada 2 Dis 2026 Netlify menjeda jalango.my kerana had penggunaan akaun habis, dan pengguna nampak halaman Inggeris Netlify "Site not available". Halaman itu dihasilkan oleh Netlify, jadi app tidak boleh mengubahnya semasa jeda.
- **Service worker (`web/public/sw.js`, `jalango-v2`):** bila pelayan memulangkan ralat 5xx untuk pembukaan halaman (contohnya hosting dijeda), telefon yang pernah membuka JalanGo memaparkan halaman JalanGo sendiri dalam BM/EN: "JalanGo sedang dipulihkan", nasihat keselamatan untuk pemandu, butang "Cuba lagi" dan cubaan semula automatik setiap 60 saat. Halaman ini terbina dalam service worker, jadi ia berfungsi walaupun tiada fail lain yang dapat dimuat. Bila tiada internet, app shell yang disimpan dipaparkan seperti biasa.
- **Had:** pengunjung yang belum pernah membuka JalanGo (contohnya dari iklan) masih nampak halaman Netlify. Untuk mereka, jeda mesti dielak: hidupkan tambah nilai automatik atau pelan berbayar dan amaran penggunaan di Netlify.

## Sokong JalanGo (sumbangan DuitNow) (3 Dis 2026)
Permintaan pemilik: butang sumbangan untuk membantu kos server dan pangkalan data.
- **Kad "Sokong JalanGo"** di Profil (bawah "Kongsi JalanGo") dan di bahagian "Sokong JalanGo" `/home` (menggantikan teks "Pilihan sumbangan akan datang"). Butang "Sokong" membuka helaian yang mengandungi:
  - jumlah cadangan RM5, RM10 dan RM20 (pembayar memasukkan jumlah sendiri dalam app bank);
  - **DuitNow QR statik** syarikat. Imej dijana semula daripada QR asal pemilik, dan sudah disemak: penerima `CIRCUIT TREE LABS SERVICES`, CRC sah, diimbas semula sama;
  - langkah imbas dan butang "Simpan QR" untuk pembayar yang menggunakan telefon yang sama;
  - penafian: sumbangan sukarela kepada pengendali JalanGo, **bukan derma amal**, tiada resit pelepasan cukai. Pembayar diminta semak nama penerima sebelum membayar.
- **Selepas perjalanan:** "Suka JalanGo? Belanja kami kopi" muncul dari perjalanan ke-5, paling kerap sekali sebulan, hanya bila prompt "Kongsi JalanGo" tidak muncul, dengan butang "Jangan tanya lagi". Kiraan disimpan dalam telefon sahaja (`jalango:support-prompt`, `utils/sharePrompt.ts`).
- Tiada data penyumbang disimpan oleh app. Dasar Privasi BM/EN dikemas kini.
- Imej QR: `web/public/brand/duitnow-jalango.png`. Kod: `web/src/components/support/SupportCard.tsx`, `components/share/ShareAfterTrip.tsx`.

## Beberapa bisnes dalam satu akaun (3 Dis 2026)
Laporan pemilik: akaun yang sudah ada bisnes kereta sewa tidak boleh mendaftar gerai makan. Puncanya ialah jadual `operators` mempunyai `UNIQUE (user_id)`, iaitu satu bisnes bagi setiap akaun.
- **Migrasi `20261220000000_multi_business.sql`:** kekangan `operators_user_id_key` dibuang, dan indeks `(user_id, created_at)` ditambah. Trigger `operators_insert_limit` menghadkan **maksimum 5 bisnes bagi setiap akaun** (`hint = too_many_businesses`). Tiada data diubah. Setiap bisnes masih disemak berasingan dengan dokumen dan statusnya sendiri, dan listing kekal terikat kepada bisnesnya.
- **Bisnes saya (`/business`):** tab bagi setiap bisnes dan **"Tambah bisnes lain"** (`?b=<id>` / `?b=new`). Borang, status, dokumen dan listing dipaparkan untuk bisnes yang dipilih.
- **Listing:** "Tambah" membawa bisnesnya (`/business/listings/new?operator=<id>`). Listing sedia ada dicari dalam semua bisnes milik akaun. Butang kembali dan padam kembali ke bisnes yang betul.
- **Kod:** `fetchMyOperators` dalam `web/src/services/operatorService.ts`, `BusinessPage.tsx`, `ListingEditorPage.tsx`, `components/business/MyListings.tsx`.

## JalanGo Ride rintis: R4 bayaran tanpa gerbang pembayaran (3 Dis 2026)
Keputusan pemilik (pilihan A): belum ada gerbang pembayaran, jadi **penumpang bayar terus kepada pemandu** melalui DuitNow QR pemandu atau tunai. JalanGo tidak memegang wang tambang. Komisen JalanGo 9% dijelaskan oleh pemandu setiap minggu.
- **Pemandu (`/pemandu`, bahagian 3):** muat naik tangkapan skrin **DuitNow QR (Terima)**: **QR bank** dan/atau **QR e-wallet** (contohnya Touch 'n Go eWallet; QR "Receive" TNG juga DuitNow QR, sudah disemak). Sekurang-kurangnya satu diperlukan (`ewallet_payload`, `ewallet_name`). Jika pemandu ada kedua-duanya, penumpang boleh tukar antara tab "Bank" dan "e-Wallet".
  - App membaca QR dalam telefon (`jsqr`) dan menyemaknya (`utils/duitnow.ts`): format EMV, CRC sah, AID DuitNow `A000000615`, nama akaun (tag 59).
  - Hanya **teks QR dan nama akaun** disimpan (`duitnow_payload`, `duitnow_name`), bukan gambar.
  - Amaran dipaparkan jika nama akaun berbeza dengan nama pemandu.
  - Menukar QR menghantar permohonan untuk disemak semula.
  - **Lulus kini wajib ada DuitNow QR** (`hint = missing_qr`).
- **Penumpang (selepas tiba):** panel **"Bayar pemandu"** dengan jumlah, DuitNow QR pemandu (dijana semula daripada teksnya, `qrcode`) dan nama penerima untuk disemak, serta pilihan bayar tunai. Bila pemandu mengesahkan bayaran, panel bertukar menjadi **resit perjalanan**: jumlah, kaedah, tarikh, dari/ke, kenderaan dan nombor rujukan.
- **Pemandu (selepas "Selesai"):** butang **"Diterima (QR)"** atau **"Diterima (tunai)"** (`ride_mark_paid`). Komisen direkod pada jumlah dibayar. Harga yang dirunding dan dikunci kekal dengan komisennya. **Sejarah & pendapatan** memaparkan tambang diterima, komisen belum dijelaskan, dan cara menjelaskannya ke DuitNow QR Circuit Tree Labs Services.
- **Admin → Ride rintis → Komisen:** komisen belum dijelaskan bagi setiap pemandu. Butang **"Tanda dijelaskan"** (`admin_settle_commission`) merekod penjelasan (`ride_commission_settlements`) dan menandakan perjalanan berkaitan sebagai dijelaskan. Kad semakan pemandu memaparkan DuitNow QR dan nama akaun.
- **Migrasi:** `supabase/migrations/20261221000000_ride_r4_payments.sql` (aditif).
- **Ujian:** `web/src/utils/duitnow.test.ts`; ujian SQL tempatan (penumpang tidak boleh menanda bayaran, orang luar tidak nampak apa-apa, komisen 9% direkod, admin menjelaskan dan baki menjadi RM0).

## Tab bawah: Ride menggantikan Simpanan (3 Dis 2026)
Keputusan pemilik: tambah tab e-hailing tanpa melebihi 5 tab.
- **Susunan baharu:** Peta · Teroka · **Ride** · Laporan · Profil (`components/layout/BottomNav.tsx`). Ride di tengah membuka `/demo/ride`, dengan lencana kecil **DEMO** (atau **RINTIS** bila `ride_settings.live` hidup).
- **Simpanan** dipindahkan ke **Profil**, sebagai kad "Simpanan" di bawah kad akaun. Alamat `/saved` masih berfungsi.
- Skrin Ride dan Mod pemandu kini ada butang **kembali ke peta** (logo dengan anak panah) di pengepala.

## JalanGo Ride rintis: R5 keselamatan dan R6 operasi admin (3 Dis 2026)
- **R5, butang "Keselamatan · SOS"** semasa tempahan berjalan (penumpang dan pemandu), dalam `components/rideDemo/SafetySheet.tsx`:
  - **Hubungi 999** (panggilan terus).
  - **Hantar SOS kepada JalanGo** (`ride_report_incident`, jenis `sos`): rekod insiden dengan lokasi anggaran (~10 m), kenderaan, plat, titik ambil dan destinasi.
  - **Kenalan kecemasan:** nama dan telefon disimpan dalam telefon sahaja (`jalango:emergency-contact`). Butang WhatsApp menghantar butiran perjalanan dan pautan lokasi semasa (`/?tempat=`) terus dari telefon pengguna.
  - **Laporkan masalah** (bukan kecemasan): rasa tidak selamat, gangguan, kemalangan, kenderaan berbeza, bayaran, lain-lain. Juga tersedia selepas perjalanan (pautan "Laporkan masalah perjalanan ini").
  - Had 10 laporan sehari setiap akaun. Hanya penumpang dan pemandu tempahan itu boleh melapor.
- **R5, penilaian dua hala:** selepas perjalanan, pemandu memberi 1–5 bintang kepada penumpang (`ride_rate_passenger`, lajur `passenger_rating`).
- **R6, Admin → Ride rintis → Operasi** (`components/admin/RideOpsPanel.tsx`, dikemas kini setiap 10 saat):
  - **Peta:** pemandu bebas (hijau), pemandu dalam perjalanan (kuning) dan tempahan menunggu (merah).
  - **Tempahan terbuka:** status, harga dan pemandu. Untuk tempahan yang masih mencari pemandu, butang **"Tawar"** menawarkannya kepada pemandu bebas pilihan admin selama 60 saat (`admin_assign_trip`); pemandu masih perlu menerima.
  - **Pemandu online:** status, masa lokasi terakhir, WhatsApp, dan butang **"Offline"** (`admin_driver_offline`).
- **R6, Admin → Ride rintis → Insiden:** SOS dahulu, kemudian insiden terbuka. Setiap insiden menunjukkan butiran, nombor pemandu, pautan lokasi, dan butang **"Selesai"** (nota tindakan wajib; `admin_handle_incident`). Kiraan merah tab Ride rintis = permohonan pemandu + insiden terbuka (`admin_counts.ride`).
- **Migrasi:** `supabase/migrations/20261222000000_ride_r5_r6.sql` (aditif). Jadual `ride_incidents` tiada akses terus; hanya melalui fungsi.
- **Privasi:** Dasar Privasi BM/EN dikemas kini.

## Pembaikan kecil (3 Dis 2026)
- Migrasi `20261223000000_search_path_fix.sql`: fungsi `ride_driver_required_docs()` kini `set search_path = ''` (amaran penasihat Supabase). Badan dan hak sama.
- Padam akaun kini juga membuang fail **dokumen pengesahan bisnes** (bucket peribadi `operator-docs`, folder `<user id>/` dan setiap laluan dalam `operator_documents`) sebelum akaun dipadam, sama seperti dokumen pemandu. Kod: `server/src/routes/account.ts` `removeOperatorDocs` (+ ujian). Dasar privasi BM/EN dikemas kini.

## Bayaran komisen pemandu (3 Dis 2026)
- Keputusan pemilik: komisen 9% dibayar **setiap Isnin** ke **DuitNow QR syarikat** (Circuit Tree Labs Services), dengan **no. plat** sebagai rujukan bayaran. Pendaftaran pemandu percuma. Rintis hanya untuk pemandu ber-EVP (tiada laluan permit teksi).
- Mod pemandu (rintis): peringatan "Komisen JalanGo tertunggak: RMx · bayar setiap Isnin" di skrin utama; tekan untuk Sejarah, yang kini menunjuk kad bayaran (jumlah tepat, rujukan no. plat, semak nama penerima, QR dan butang Simpan QR). Kod: `web/src/components/payments/CommissionPayCard.tsx`.
- Teks "setiap minggu" pada panel bayaran pemandu dan borang /pemandu kini "setiap Isnin". Admin › Ride Rintis › Komisen: padankan no. plat dan jumlah dalam penyata bank sebelum "Tanda dijelaskan".
- Tiada perubahan pangkalan data atau server.

## R7: App JalanGo Pemandu untuk Android dan iOS (3 Dis 2026)
- Folder baru `driver-app/`: app native **JalanGo Pemandu** (`my.jalango.driver`, Capacitor 8) yang membuka mod pemandu jalango.my (`/demo/driver`). Setiap deploy web terus mengemas kini app tanpa keluaran baru di kedai app.
- Kelebihan berbanding pelayar, **hanya semasa online**:
  - lokasi terus dihantar walaupun app di latar belakang atau skrin ditutup (Android paparkan notifikasi tetap "JalanGo Pemandu: anda online");
  - skrin kekal hidup;
  - notifikasi telefon bila ada tawaran tempahan baru semasa app di latar belakang.
- Jika lokasi tidak dibenarkan, mod pemandu tunjuk amaran merah dengan butang ke tetapan app.
- Dalam app, log masuk dengan e-mel dan kata laluan sahaja (butang Google/Facebook disembunyikan kerana tidak berfungsi dalam app).
- Tiada internet: skrin "Tiada sambungan internet" dengan butang Cuba semula.
- Ikon dan skrin pembuka daripada logo JalanGo.
- Kod web: `web/src/lib/native.ts` (+ ujian) — tiada kesan kepada pelayar/PWA.
- GitHub Actions **Driver app (Android)** membina APK debug untuk diuji terus di telefon Android (tanpa akaun Play). Perubahan dalam `driver-app/` sahaja tidak mencetuskan deploy Netlify.
- Belum: tanda tangan untuk Google Play / App Store (perlu akaun pembangun), push notification sebenar (perlu projek Firebase). Langkah penerbitan dalam `driver-app/README.md`.
- Dasar Privasi BM/EN dikemas kini (lokasi latar belakang semasa online).

## Ringkaskan panel laluan sebelum Mula (4 Dis 2026)
- Panel pilihan laluan kini ada butang **ringkaskan** (anak panah ke bawah, di sebelah nama destinasi). Panel mengecil menjadi satu bar kecil di bawah: masa dan jarak laluan dipilih, nama destinasi, dan butang **Mula**; peta dibingkai semula supaya seluruh laluan kelihatan.
- Tekan bar itu untuk buka semula semua pilihan laluan. Kod: `web/src/components/navigation/RoutePanel.tsx`, `web/src/components/map/RouteLayer.tsx`. Tiada perubahan server atau pangkalan data.

## Titik ambil "lokasi saya": tempat anda berada sekarang (4 Dis 2026)
- Ride: "lokasi saya" kini mencari **restoran/kedai makan** juga, selain kedai serbaneka dan stesen minyak (dalam 300 m). Tempat dalam **50 m** dianggap tempat anda berada sekarang dan dipaparkan sebagai **"Di Vicmoro Restaurant"** (bukan "Dekat"); selebihnya, kedai serbaneka dan stesen minyak diutamakan kerana mudah dilihat dari jalan.
- **"Bukan di sini? Pilih:"** menunjuk sehingga 3 tempat lain berdekatan untuk dipilih (GPS dalam bangunan kadang-kadang tersasar).
- Butang sasaran (lokasi semasa) kini mengambil GPS baharu dan mencari semula tempat terdekat, dengan penunjuk "Mencari tempat terdekat…".
- Nama tempat bergantung pada data Mapbox; tempat yang tiada boleh ditambah di Admin › Carian. Kod: `web/src/utils/pickupLandmark.ts` (`landmarkCandidates`, + ujian), `web/src/pages/RideDemoPage.tsx`.

## Carian berlapis: AI cari di internet secara automatik (4 Dis 2026)
- Turutan carian bila pengguna mencari tempat: (1) tempat JalanGo sendiri (Admin › Carian, POI JalanGo), (2) Mapbox, (3) OpenStreetMap (Photon), (4) carian pintar (AI betulkan ejaan), (5) **AI cari di internet** (`POST /api/assistant/locate`, carian web Anthropic, **domain Google disekat**), (6) pilihan terakhir: **Cari di Google Maps → Kongsi → Salin pautan → tampal** dalam kotak carian (`/api/geo/link` baca koordinat dari pautan; tiada API atau data Google disimpan).
- Lapisan 5 kini **bermula sendiri** (`AiAutoFind`) bila lapisan 1–4 tiada hasil: tunggu 0.9 s selepas berhenti menaip, "AI sedang mencari di internet…", dan hasilnya dipaparkan sebagai baris yang boleh ditekan. Satu panggilan bagi setiap teks carian setiap lawatan (cache dalam halaman). Log masuk sahaja; dikira dalam had harian (`LOCATE_DAILY_LIMIT`, 10). Pengguna yang tidak log masuk melihat butang "Cari alamat dengan AI" (minta log masuk) dan bantuan Google Maps.
- Ada di **carian peta utama** dan **carian Ride** (destinasi dan titik ambil).
- Alat baharu AI `find_address`: jika tempat itu tiada dalam peta (contoh bengkel kecil) tetapi laman web memberi **alamat jalan**, alamat itu dicari di Mapbox (geocoding v6) dan OpenStreetMap; hanya jalan/alamat dipulangkan. Ketepatan baharu **`approx`**: pin di jalan itu, berlabel kuning "Anggaran: dari alamat di internet · Pin di jalan yang sama, mungkin bukan betul-betul di pintu". Hasil `find_address` tidak pernah dikira "tepat"; `approx` untuk tempat yang bukan dari `find_address` tidak dipin.
- **JalanGo belajar**: tempat yang ditemui AI (tepat atau anggaran) direkod dalam `search_misses` (nota "AI web (…): sumber", petunjuk nama + koordinat) supaya admin nampak "AI jumpa di web (semak dulu)" dalam Admin › Carian dan boleh tambah untuk semua orang. Tanpa akaun pengguna. Tiada migrasi.
- Privasi BM/EN dikemas kini (carian AI bermula sendiri; tempat yang ditemui disimpan untuk semakan admin).

## Admin › Statistik: kad "Sekarang" (4 Dis 2026)
- Kad baharu di atas Statistik: **Sedang guna** (peranti dengan JalanGo terbuka dalam 5 minit terakhir), **Sedang navigasi** (dalam mod navigasi), **Pemandu dalam talian** (Ride: `online` dan lokasi dikemas kini dalam 10 minit). Dikemas kini sendiri setiap 30 saat.
- Semasa app dibuka, telefon menghantar `ping_presence(p_device, p_state)` kira-kira setiap 2 minit dan terus bila navigasi bermula atau tamat. Keadaan "open" hanya dihantar bila halaman dipaparkan; "navigating" diteruskan selagi pemasa telefon berjalan. ID rawak yang sama seperti kiraan harian; tiada lokasi, akaun atau destinasi. Hanya keadaan terakhir disimpan (`app_presence`, satu baris setiap peranti). Ikut suis "Kira peranti ini dalam statistik".
- Migrasi `20261224000000_app_presence.sql` (tambahan sahaja): jadual `app_presence`, `ping_presence` (anon), `admin_presence` (admin sahaja).
- Privasi BM/EN dikemas kini.

## Telefon admin tidak dikira dalam statistik (4 Dis 2026)
- Bila akaun admin log masuk pada sesebuah telefon (`admin_status`), telefon itu ditanda (`jalango:admin-device` dalam storan peranti) dan tidak lagi dikira dalam kiraan harian, sumber kedatangan atau kad "Sekarang". Suis Profil → "Kira peranti ini dalam statistik" yang dihidupkan semula membuang tanda itu sehingga admin log masuk lagi. Tiada migrasi.

## Pembaikan: pautan lokasi live dan pautan Google Maps (7 Dis 2026)
- **Lokasi live (`/live/…`) rosak bila dibuka terus dari pautan** (contoh dari WhatsApp): halaman itu mencipta peta sebelum token Mapbox ditetapkan (token hanya ditetapkan oleh peta utama), jadi ia terus memaparkan "Ada masalah". Penonton yang tekan "Muat semula" atau buka laman utama hanya nampak peta mereka sendiri. Kini token ditetapkan dalam `LiveViewPage` dan `PoiMapPreview`. Ujian baharu `mapboxToken.guard.test.ts` memastikan setiap fail yang mencipta peta menetapkan token.
- **Pautan Google Maps tanpa koordinat** (pautan Kongsi dari iPhone, `?q=Nama, alamat`): nama dengan tag cawangan ("The Brew House | Kuchai Lama • KL") kini dicari juga sebagai nama teras ("The Brew House"). Jika tempat itu tiada dalam Mapbox/OpenStreetMap, jalan dalam alamat pautan ("Jalan Kuchai Maju 11, …, 58200 Kuala Lumpur") dicari di Mapbox/OSM: tempat itu berhampiran jalan tersebut (≤1.5 km) dipilih jika ada, jika tidak pin diletak di jalan itu (`kind: 'address'`). Jalan lain tidak pernah dipilih; tiada padanan bermaksud tiada pin. Tiada API Google dipanggil.

## Carian: nama tempat diutamakan bila tiada padanan penuh (7 Dis 2026)
- Contoh: "Park and ride ktm rawang" sebelum ini menunjukkan Park and Ride di KL, Subang, Klang dan Seremban dahulu, manakala Rawang di tempat ke-5. Stesen KTM Rawang langsung tiada.
- **Susunan baharu** (`coverage` dalam `rankByMatch`): bila tiada tempat yang mengandungi semua perkataan, hasil disusun ikut perkataan yang dipadankan. Nama tempat ("rawang") bernilai 5, perkataan transit (ktm, lrt, stesen) bernilai 2, dan jenis tempat (park, ride, jalan, taman, hospital…) bernilai 1. Padanan dalam alamat sahaja dikira ¾. Kata hubung (and, dan, di, ke) diabaikan. Tempat yang mengandungi semua perkataan masih di atas.
- **Perkataan kemudahan dibuang** (`withoutFacility`): "park and ride", "parking", "car park", "tempat letak kereta", "pintu masuk", "drop off" dan "pick up" dibuang untuk turut mencari tempat itu sendiri ("ktm rawang" → "stesen ktmb rawang"). Jadi Stesen KTMB Rawang kini muncul di atas.

## Statistik: bot tidak dikira (8 Dis 2026)
- Enjin carian (Googlebot, Bingbot…), pratonton pautan (WhatsApp, Facebook, Telegram, Twitter, LinkedIn, Slack, Discord…), alat ujian (Lighthouse, PageSpeed, HeadlessChrome) dan pelayar automatik (`navigator.webdriver`) tidak lagi dikira dalam kiraan harian, sumber kedatangan atau kad "Sekarang" (`isLikelyBot` dalam `statsOptedOut`). Sebelum ini setiap lawatan bot kelihatan seperti peranti baru kerana storannya sentiasa kosong. Data lama tidak dapat dibersihkan (agen pelayar tidak disimpan). Pelayar dalam app (Facebook, Instagram) masih dikira. Tiada migrasi.

## Statistik navigasi tanpa nama (7 Dis 2026)

- Admin › Statistik ada kad **Navigasi (14 hari)**: bilangan navigasi *mula* dan *sampai* sehari, serta jumlah perjalanan yang disimpan pengguna log masuk (jumlah sahaja, tiada destinasi).
- **Destinasi mengikut negeri (30 hari)**: negeri destinasi, hanya dipaparkan bila ada 3 navigasi atau lebih. Tiada destinasi individu ditunjukkan kepada admin.
- Telefon kira negeri destinasi sendiri (luar talian, `stateAt`) dan hantar `count_nav(event, state)` sahaja: tiada ID peranti, akaun, koordinat atau nama tempat. Peranti admin, bot dan yang pilih keluar statistik tidak dikira.
- Migrasi `20261225000000_nav_stats.sql`: jadual `nav_daily(day, state, starts, arrivals)`, `count_nav()` (anon), `admin_nav_stats()` (admin sahaja). Tambahan sahaja.
- Halaman Privasi (BM/EN) dikemas kini.

## Local Discovery Fasa 1a: bisnes dalam carian dan di peta (8 Dis 2026)

Keputusan pemilik: mula dengan **JalanGo Local Discovery** (direktori bisnes percuma), bukan sistem iklan. Tiada tajaan atau bayaran dalam fasa ini.
- **Carian utama:** listing yang disiarkan (bisnes diluluskan admin) kini dicari bersama JalanGo, Mapbox dan OSM.
  - Padanan ikut **nama listing atau nama bisnes** (semua perkataan mesti sepadan), atau ikut **jenis** bila carian hanya jenis itu ("homestay", "kereta sewa", "kedai makan dekat sini"). Carian jenis hanya memaparkan bisnes berdekatan: kedai makan ≤15 km, homestay dan kereta sewa ≤50 km.
  - Maksimum 3 bisnes setiap carian, diletakkan selepas pilihan admin. Perkataan lain (cth. "ktm rawang", "nasi kandar") tidak memaparkan bisnes.
  - Lencana **"Bisnes disemak"**. Kad tempat ada butang **"Lihat bisnes"** ke `/sewa/:id`.
  - Kod: `server/src/services/listingSearch.ts` (+ ujian), disambung dalam `smartSearch`. Senarai listing disimpan 60 saat dalam pelayan; jika pangkalan data gagal atau lambat, carian diteruskan tanpanya.
- **Pin di peta:** pin hijau kecil untuk setiap listing disiarkan, dari zoom 11, dikelompokkan bila rapat (tekan kelompok untuk zoom). Tekan pin → kad tempat (arah + Lihat bisnes). **Disembunyikan semasa navigasi.** Kod: `web/src/components/map/BusinessPins.tsx`, `fetchBusinessPins` dalam `marketService.ts`.
- Tiada migrasi dan tiada data baharu dikumpul (listing awam sedia ada sahaja).
- Seterusnya (Fasa 1b): jenis bisnes "Kedai & servis", "Ini bisnes saya" untuk tempat sedia ada, statistik carian/pin untuk peniaga.

## Local Discovery Fasa 1b: Kedai & servis, "Ini bisnes saya", statistik jangkauan (8 Dis 2026)

- **Jenis bisnes baharu "Kedai & servis"** (`kind = 'shop'`): bengkel, kedai runcit, dobi, kedai gunting, salun, kedai telefon, farmasi/kesihatan, servis (tukang, elektrik, paip) dan lain-lain.
  - **Semakan lebih ringan:** hanya **gambar premis** wajib; SSM dan lesen majlis pilihan (lencana "Premis disemak", + SSM jika ada).
  - **Listing:** jenis kedai, waktu buka/tutup, hari cuti, senarai servis/barang dengan harga (hingga 25), harga "Dari RM…", lokasi, hingga 8 gambar. Tiada kalendar.
  - Dipaparkan di `/sewa` (tapisan **Kedai & servis**), halaman listing, pin peta dan carian.
  - **Carian:** nama kedai, atau jenis kedai bila carian hanya jenis itu ("bengkel", "dobi dekat sini", "kedai runcit", "barber", "farmasi"), dalam 15 km. Kategori dipaparkan ikut jenis (cth. "Dobi").
- **"Ini bisnes saya"** pada kad tempat peta JalanGo (POI):
  - Tempat disimpan dalam telefon (`jalango:business-claim`), borang bisnes diisi dengan nama dan jenis (restoran → kedai makan, hotel → homestay, lain → kedai & servis; bengkel/runcit/klinik → jenis kedai).
  - Selepas bisnes diluluskan, listing baharu bermula dengan nama dan lokasi tempat itu, dan disimpan dengan `listings.poi_id`.
  - **Admin → Listing:** kad "Menuntut tempat di peta" (nama, alamat, jarak dari lokasi listing, amaran jika >300 m atau ada tuntutan lain) melalui `admin_listing_claim()`. Data POI (OpenStreetMap) tidak diubah.
- **Statistik jangkauan untuk peniaga** (Bisnes saya, 30 hari): **muncul dalam carian** dan **pin ditekan**, selain paparan, WhatsApp dan panggilan. Sekali sehari bagi setiap peranti (ID rawak), tanpa teks carian, akaun atau lokasi.
- **Migrasi `20261226000000_local_discovery.sql`:** kekangan `kind` (operators, listings) diluaskan dengan `'shop'` (drop + add seperti migrasi kedai makan; tiada data diubah), trigger `check_shop_listing`, lajur `listings.poi_id`, jadual `listing_reach`, fungsi `log_listing_reach`, `my_listing_reach`, `admin_listing_claim`.
- Halaman Privasi dan Terma (BM/EN) dikemas kini.
- **Pembaikan kecil:** `server/src/services/listingSearch.ts` diformat semula ke gaya repo (petikan tunggal).

## Ringkasan mingguan peniaga & bahasa poster (10 Dis 2026)

- **"Minggu ini" di Bisnes saya** (bisnes yang diluluskan): 7 hari lepas berbanding 7 hari sebelumnya, dijumlahkan untuk semua listing bisnes itu: muncul dalam carian, pin peta ditekan, halaman dibuka, WhatsApp, panggilan, minta arah. Setiap angka ada anak panah naik/turun dan peratus (atau "baru" jika minggu lepas kosong).
  - Ayat ringkas: "Bisnes anda dilihat X kali dan Y orang menghubungi atau minta arah."
  - Jika dua minggu kosong: tip untuk melengkapkan listing (gambar, waktu buka, servis) dan berkongsi pautan.
  - Tiada data baharu dikumpul: guna kiraan sedia ada (`listing_events`, `listing_reach`), sekali sehari bagi setiap telefon.
  - **Migrasi `20261228000000_business_week.sql`:** fungsi `my_business_week(p_operator)` (authenticated sahaja; hanya listing milik pemanggil). Tambahan sahaja.
- **Bahasa ikut poster QR** (`/business`): `utm_campaign` berakhir `_en` → paparan Inggeris; `_zh` → Inggeris + sambutan ringkas dalam bahasa Cina di atas borang. `?lang=ms|en|zh` juga diterima. Hanya digunakan jika pelawat belum pernah memilih bahasa sendiri (`web/src/lib/landingLang.ts`).

## Notis perkhidmatan & Sokong JalanGo bila terhenti (23 Dis 2026)

- **Notis kawalan pemilik** melalui `web/public/status.json` (tanpa ubah kod, satu deploy):
  - `{ "state": "ok" }`: biasa (lalai).
  - `{ "state": "notice", "ms": "…", "en": "…" }`: sepanduk kuning di atas skrin yang boleh ditutup, dengan butang **Sokong** (cth. "JalanGo mungkin berhenti pada 31 Januari").
  - `{ "state": "paused", "ms": "…", "en": "…" }`: notis skrin penuh "JalanGo dihentikan buat sementara" dengan butang **Sokong JalanGo** (DuitNow QR) dan **Tutup**. Teks lalai disediakan jika `ms`/`en` tidak diisi.
  - Disemak semasa app dibuka, setiap 15 minit dan bila app kembali ke skrin. Nilai yang salah ejaan dibaca sebagai `ok`, supaya app tidak tersekat (`web/src/lib/serviceStatus.ts`, `components/support/ServiceNotice.tsx`).
  - Ditutup untuk lawatan itu sahaja (`sessionStorage`); mesej baharu dipaparkan semula.
- **Hosting terhenti** (`status.json` menjawab 5xx, cth. Netlify `usage_exceeded`) semasa app terbuka: notis "JalanGo tidak dapat dihubungi" dengan butang Sokong.
- **Halaman "JalanGo sedang dipulihkan"** (service worker, bila hosting menjawab 5xx) kini memaparkan **DuitNow QR** dan "Simpan QR". QR disimpan dalam telefon (`jalango-v3`), jadi ia kelihatan walaupun hosting terhenti.
- Tiada data baharu dikumpul.
