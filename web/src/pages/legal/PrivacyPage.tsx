import { LEGAL } from '@/lib/legal';
import { Contact, LegalPage, Ul, type Lang, type LegalSection } from './LegalPage';

const ms: LegalSection[] = [
  {
    title: 'Siapa kami',
    body: (
      <p>
        JalanGo ialah aplikasi navigasi dan komuniti jalan raya untuk pengguna di Malaysia, dikendalikan oleh <strong>{LEGAL.operator}</strong> (No. Pendaftaran SSM {LEGAL.registration}), {LEGAL.address} (“kami”).
        Dasar ini menerangkan data peribadi yang kami proses selaras dengan Akta Perlindungan Data Peribadi 2010 (PDPA). Hubungi kami: <Contact lang="ms" />.
      </p>
    ),
  },
  {
    title: 'Data yang kami kumpul',
    body: (
      <Ul>
        <li><strong>Akaun:</strong> email, nama (jika diberi) dan, jika anda log masuk dengan Google atau Facebook, maklumat profil asas yang mereka kongsi (nama, email, gambar profil). Gambar profil dipaparkan kepada anda sahaja di halaman Profil, dimuatkan terus daripada Google/Facebook; JalanGo tidak menyalinnya.</li>
        <li><strong>Lokasi:</strong> kedudukan GPS peranti anda digunakan dalam app untuk memaparkan peta, mencari tempat berdekatan dan navigasi. Untuk carian dan laluan, koordinat (titik mula, destinasi dan titik laluan) dihantar ke pelayan kami dan penyedia peta. Jika anda tampal pautan Google Maps, pelayan kami membuka pautan itu (tanpa maklumat anda) untuk membaca lokasinya.</li>
        <li><strong>Carian suara (pilihan):</strong> jika anda tekan butang mikrofon, suara anda ditukar ke teks oleh pelayar telefon anda (contohnya Google di Chrome atau Apple di Safari). JalanGo hanya menerima teks itu untuk mencari tempat dan tidak merakam atau menyimpan suara anda.</li>
        <li><strong>JalanGo Ride (DEMO, /demo/ride dan /demo/driver):</strong> prototaip untuk demonstrasi sahaja, tiada perkhidmatan sebenar atau bayaran. Bila anda menempah, kami simpan bersama akaun anda: jenis perkhidmatan (lapangan terbang, terus, ikut jam atau banyak hentian), titik ambil, destinasi atau senarai tempat lawatan, kategori kenderaan, masa tempahan berjadual (jika ada), nombor penerbangan dan bilangan beg (jika anda isi), anggaran tambang demo, PIN 4 digit untuk memulakan perjalanan, status tempahan dan rating yang anda beri. Tempahan ditawarkan kepada seorang pemandu demo terdekat pada satu masa; pemandu itu nampak titik ambil, destinasi dan butiran perkhidmatan (tanpa nama atau akaun anda). Bila anda online sebagai pemandu demo, kategori, kenderaan, plat demo, nama operator (pilihan) dan kedudukan telefon anda (setiap 5 saat) disimpan; hanya penumpang tempahan yang anda terima nampak kedudukan itu dan purata rating anda. Offline memadam kedudukan terakhir. Anda boleh melihat sejarah tempahan anda sendiri. <strong>Rundingan harga (demo):</strong> untuk memberi harga cadangan, pelayan JalanGo mengira laluan tempahan anda sendiri dan menyimpan sebut harga (titik ambil, destinasi, hentian, jarak, masa dan anggaran tol) bersama akaun anda; sebut harga dipadam selepas sehari. Setiap tawaran dan tawaran balas (jumlah, pihak yang membuat tawaran, pusingan, status dan masa), harga yang dipersetujui, tol, serta komisen demo disimpan bersama tempahan. Pemandu hanya nampak tawaran dalam rundingan dengannya, tanpa nama atau akaun anda. Tiada bayaran dibuat dan tiada komisen dikutip. Tempahan demo dan tawarannya dipadam selepas 30 hari.</li>
        <li><strong>Bayaran JalanGo Ride (rintis):</strong> penumpang membayar tambang <strong>terus kepada pemandu</strong> melalui DuitNow QR pemandu atau tunai; JalanGo tidak menerima atau memegang wang tambang dan tidak menyimpan maklumat bank penumpang. Pemandu memberi DuitNow QR mereka (bank, dan/atau e-wallet seperti Touch 'n Go) dalam permohonan; app membaca QR itu dalam telefon pemandu dan kami simpan hanya teks QR dan nama akaun yang tertera di dalamnya (bukan gambar). Penumpang tempahan pemandu itu nampak QR dan nama akaun tersebut selepas perjalanan bermula, supaya boleh membayar. Bagi setiap perjalanan kami simpan jumlah dibayar, kaedah (QR/tunai), masa, dan komisen JalanGo (9%) yang dijelaskan oleh pemandu setiap minggu kepada Circuit Tree Labs Services; penjelasan komisen direkod oleh admin. Rekod ini disimpan bersama tempahan (30 hari) dan rekod penjelasan komisen disimpan untuk perakaunan.</li>
        <li><strong>Keselamatan JalanGo Ride (SOS dan laporan):</strong> semasa atau selepas perjalanan, penumpang atau pemandu boleh menekan "Hantar SOS" atau melaporkan masalah. Kami simpan jenis laporan, keterangan (jika diberi), lokasi anggaran anda (dibundarkan kira-kira 10 m), masa, pihak yang melapor (penumpang atau pemandu), akaun anda (untuk susulan) dan butiran perjalanan (kenderaan, plat, titik ambil dan destinasi). Laporan hanya dilihat oleh admin JalanGo (dengan pengesahan dua langkah) dan disimpan sebagai rekod keselamatan walaupun tempahan dipadam; ia dipadam bila akaun anda dipadam. <strong>Kenalan kecemasan</strong> (nama dan telefon) disimpan dalam telefon anda sahaja; butang WhatsApp menghantar butiran perjalanan dan lokasi anda terus dari telefon anda kepada kenalan itu, bukan melalui JalanGo. Pemandu boleh memberi penilaian 1–5 bintang kepada penumpang selepas perjalanan; penilaian ini disimpan bersama tempahan.</li>
        <li><strong>Sokong JalanGo (pilihan):</strong> sumbangan dibuat terus dari app bank atau e-wallet anda melalui DuitNow QR kepada Circuit Tree Labs Services. App JalanGo tidak menerima atau menyimpan maklumat bank anda. Seperti mana-mana pemindahan DuitNow, bank kami menunjukkan nama pembayar, jumlah dan masa dalam penyata akaun syarikat; maklumat ini digunakan untuk rekod perakaunan sahaja. Telefon anda mengingati sama ada anda telah menekan "Jangan tanya lagi" (dalam peranti sahaja).</li>
        <li><strong>Chat dan pembatalan tempahan JalanGo Ride:</strong> penumpang dan pemandu sesuatu tempahan boleh berbalas mesej teks (contohnya untuk bertemu di lapangan terbang). Mesej disimpan bersama tempahan dengan masa dan pihak yang menghantar (penumpang atau pemandu), tanpa nama atau ID akaun; hanya penumpang dan pemandu tempahan itu boleh membacanya, semasa tempahan berjalan dan sehingga 1 jam selepas ia tamat. Bila tempahan dibatalkan, kami simpan pihak yang membatalkan dan sebabnya (contohnya "tukar fikiran" atau "penumpang tidak muncul"). Mesej dan sebab pembatalan dipadam bersama tempahan selepas 30 hari, atau bila akaun dipadam.</li>
        <li><strong>Pendaftaran pemandu JalanGo Ride (rintis, pilihan, log masuk, /pemandu):</strong> bila anda memohon menjadi pemandu rintis, kami simpan bersama akaun anda: nama penuh, nombor telefon, kawasan tempat tinggal, kategori, model, tahun dan nombor plat kenderaan, tarikh tamat lesen memandu, lesen PSV, permit kenderaan e-hailing (EVP), insurans dan PUSPAKOM (jika ada), status permohonan dan nota semakan. Dokumen yang anda muat naik (MyKad, lesen, PSV, EVP, geran, insurans, PUSPAKOM dan lain-lain) disimpan dalam storan <strong>peribadi</strong> di bawah folder nombor permohonan rawak (bukan ID akaun); gambar dikecilkan dan data EXIF dibuang sebelum dimuat naik. Maklumat dan dokumen ini <strong>hanya boleh dilihat oleh anda dan admin JalanGo (dengan pengesahan dua langkah)</strong>, dan hanya digunakan untuk menyemak kelayakan anda sebagai pemandu dan menghubungi anda tentang rintis. Setiap keputusan admin direkod. Bila rintis bermula, penumpang tempahan anda akan nampak model kenderaan dan nombor plat yang diluluskan (bukan dokumen, nombor telefon atau nama penuh anda). Anda boleh tarik balik permohonan bila-bila masa di /pemandu: permohonan dan semua dokumen dipadam terus. Semuanya juga dipadam bila akaun dipadam.</li>
        <li><strong>App JalanGo Pemandu (Android/iOS, untuk pemandu sahaja):</strong> app ini memaparkan mod pemandu jalango.my. <strong>Hanya semasa anda online</strong>, app terus menghantar lokasi telefon anda kepada JalanGo walaupun app di latar belakang atau skrin ditutup, supaya penumpang berdekatan boleh menempah dan melihat anda tiba; Android memaparkan notifikasi tetap selagi ini berlaku. Lokasi digunakan dengan cara yang sama seperti mod pemandu di pelayar (kedudukan semasa untuk tempahan, bukan sejarah perjalanan anda). Bila anda tekan Offline atau menutup app, perkongsian lokasi berhenti. App juga memastikan skrin kekal hidup semasa online dan memaparkan notifikasi telefon untuk tawaran tempahan baru (dibuat dalam telefon anda, tiada token notifikasi dihantar kepada kami). Log masuk dalam app hanya dengan e-mel dan kata laluan.</li>
        <li><strong>Kandungan yang anda kongsi:</strong> laporan jalan raya (jenis, nota, lokasi, masa), undian, jalan pintas (shortcut), laluan komuniti, rekod kemalangan, tempat yang anda syorkan, dan pengesahan "Masih berlaku?" (Ya/Tidak) bagi peringatan kawasan.</li>
        <li><strong>Rekod dan gambar kemalangan (pilihan):</strong> lokasi, tarikh, waktu, kenderaan terlibat, keadaan mangsa dan nota yang anda masukkan dipaparkan kepada semua pengguna tanpa nama anda. Gambar disimpan secara peribadi dan hanya dipaparkan selepas disemak admin. Gambar yang diluluskan dihantar oleh pelayan JalanGo dengan pautan yang hanya mengandungi nombor rekod, bukan ID akaun atau lokasi fail anda. Lokasi GPS dan maklumat kamera dalam gambar dibuang dalam telefon anda sebelum dimuat naik. Anda boleh memadam rekod anda sendiri.</li>
        <li><strong>Sejarah perjalanan:</strong> destinasi, masa, jarak, tempoh dan rating. Disimpan dalam peranti, dan dalam akaun anda jika log masuk. <strong>Jejak GPS perjalanan disimpan dalam peranti sahaja</strong> dan hanya dikongsi jika anda sendiri memilih untuk berkongsi jalan pintas atau laluan komuniti. Laluan komuniti juga menunjukkan tarikh dan tempoh sebenar perjalanan itu. Laluan yang anda simpan (Simpanan → Laluan) juga disimpan dalam peranti sahaja.</li>
        <li><strong>Ikut perjalanan awam:</strong> bila anda tekan "Mula ikut perjalanan", pilihan tren/bas itu dan langkah semasa disimpan dalam peranti sahaja (supaya perjalanan diteruskan selepas muat semula). Kedudukan GPS dibandingkan dengan laluan tren dalam telefon anda dan tidak dihantar ke mana-mana. Dipadam bila anda tamatkan perjalanan, atau beberapa jam selepas waktu tiba.</li>
        <li><strong>Operator bisnes (pilihan):</strong> jika anda mendaftar homestay, kereta sewa, kedai makan atau kedai & servis, kami menyimpan maklumat bisnes (nama, kawasan, telefon, SSM, butiran lesen APAD dan insurans) dan dokumen pengesahan (cth. IC, bukti pemilikan, gambar premis, lesen, sijil halal). Dokumen disimpan secara peribadi, hanya boleh dilihat oleh anda dan admin JalanGo, dan hanya digunakan untuk mengesahkan bisnes anda. Gambar dikecilkan dan maklumat lokasi dalam gambar dibuang sebelum dimuat naik. Gambar listing yang diluluskan dihantar kepada pelanggan oleh pelayan JalanGo dengan pautan yang hanya mengandungi nombor gambar, bukan ID akaun anda atau lokasi fail. Anda boleh memadam dokumen anda sendiri; semua dokumen pengesahan juga dipadam dari storan bila akaun dipadam. Jika anda menekan "Ini bisnes saya" pada tempat di peta, tempat itu disimpan dalam telefon anda sehingga listing dibuat, kemudian listing dikaitkan dengan tempat itu untuk semakan admin. Untuk statistik pemilik bisnes, JalanGo mengira berapa kali listing muncul dalam carian dan berapa kali pinnya ditekan, sekali sehari bagi setiap peranti dengan ID rawak yang sama seperti kiraan penggunaan; teks carian, akaun dan lokasi tidak dihantar.</li>
        <li><strong>Kiraan penggunaan tanpa nama:</strong> setiap telefon atau pelayar mendapat ID rawak yang dibuat dalam peranti itu, dan JalanGo merekod sekali sehari bahawa ID itu membuka app (serta sama ada app dipasang di skrin utama). Ia tidak dikaitkan dengan akaun, alamat IP atau lokasi, dan hanya digunakan untuk mengira bilangan pengguna aktif. Semasa app dibuka, ID yang sama juga dihantar kira-kira setiap 2 minit bersama keadaan "sedang buka" atau "sedang navigasi" (tanpa lokasi atau destinasi; hanya keadaan terakhir disimpan) supaya kami tahu berapa orang sedang menggunakan JalanGo pada masa itu. Bila anda mula navigasi dan bila sampai, app menghantar kiraan "mula" atau "sampai" bersama negeri destinasi sahaja (dikira dalam telefon anda), tanpa ID peranti, akaun, koordinat atau nama tempat. Kiraan ini disimpan sebagai jumlah harian bagi setiap negeri, dan admin hanya nampak negeri yang mempunyai 3 navigasi atau lebih. Bila app memberi amaran tentang laporan jalan di hadapan semasa navigasi, ia menambah 1 pada kiraan "pemandu diberi amaran" laporan itu, dengan menghantar ID laporan sahaja (tanpa ID peranti, akaun, lokasi atau masa). Pelapor nampak jumlah kiraan ini, bersama bilangan laporan dan pengesahan, di Profil mereka. <strong>Sumber kedatangan:</strong> pada lawatan pertama sahaja, bersama ID rawak yang sama, kami merekod saluran yang membawa anda (cth. Google, TikTok, WhatsApp, laman lain atau terus), kempen pemasaran (tag UTM dalam pautan), nama domain laman perujuk dan halaman pertama yang dibuka. Kami tidak menyimpan ID klik iklan, URL penuh, IP atau lokasi. Pendaftaran akaun dan bisnes baharu dikira sebagai jumlah harian bagi setiap saluran sahaja, tanpa kaitan antara peranti dan akaun. Data ini disimpan 13 bulan (jumlah harian tanpa ID: 36 bulan) dan hanya digunakan untuk mengukur saluran pemasaran. Anda boleh matikannya di Profil → Privasi → "Kira peranti ini dalam statistik".</li>
        <li><strong>Data trafik tanpa nama (pilihan):</strong> jika anda bersetuju, kelajuan dan kedudukan semasa navigasi dihantar <strong>tanpa akaun</strong>, menggunakan ID perjalanan rawak. Kedudukan dalam lingkungan 300 m dari titik mula dan destinasi tidak dihantar.</li>
        <li><strong>Kongsi lokasi live (pilihan):</strong> jika anda mulakan perkongsian, kedudukan terkini, kelajuan, arah, destinasi dan ETA anda boleh dilihat oleh sesiapa yang mempunyai pautan, sehingga anda hentikan atau ia tamat (maksimum 12 jam). Semasa navigasi, penerima juga nampak status kesesakan (jika anda bergerak bawah 15 km/j lebih 2 minit) dan anggaran lewat; untuk ini app anda menyemak semula trafik ke destinasi setiap 5 minit. Hanya kedudukan terkini disimpan, tanpa sejarah, dan ia dipadam sebaik perkongsian dihentikan. Penerima pautan boleh pilih amaran "bila dekat dengan saya": lokasi penerima hanya digunakan dalam telefonnya untuk mengira jarak dan tidak dihantar kepada anda, JalanGo atau sesiapa.</li>
        <li><strong>Mod Driver (pilihan):</strong> jika anda hidupkan Mod Driver semasa berkongsi lokasi live, sesiapa yang ada pautan itu juga nampak kenderaan, nombor plat, nombor WhatsApp (jika diberi) dan nama hentian seterusnya dari itinerari anda. Nombor telefon dipadam sebaik perkongsian dihentikan. Butiran kenderaan dan nombor telefon juga disimpan dalam peranti anda untuk kegunaan seterusnya.</li>
        <li><strong>Konvoi (pilihan):</strong> jika anda mula atau sertai konvoi, nama paparan, warna, kedudukan terkini, kelajuan, arah, ETA dan status tiba anda boleh dilihat oleh <strong>ahli konvoi itu sahaja</strong>. Hanya kedudukan terkini disimpan (tiada sejarah). Kedudukan dipadam apabila anda keluar, dikeluarkan oleh ketua, atau konvoi ditamatkan; konvoi tamat sendiri selepas 12 jam. Nama konvoi dan senarai ahli kekal sehingga akaun dipadam. <strong>Chat konvoi:</strong> mesej (dan, untuk butang pantas seperti "Singgah minyak", kedudukan anda ketika itu) hanya dilihat oleh ahli konvoi. Mesej dipadam apabila ketua menamatkan konvoi; jika konvoi tamat sendiri selepas 12 jam, mesej terus disembunyikan dan dipadam tidak lama kemudian.</li>
        <li><strong>Amaran “Jangan potong” (eksperimen, pilihan):</strong> jika dihidupkan, semasa navigasi kedudukan, arah dan kelajuan anda ditukar secara langsung dengan pemandu JalanGo berdekatan menggunakan ID rawak setiap perjalanan. Data ini tidak disimpan dalam pangkalan data.</li>
        <li><strong>Dalam peranti sahaja:</strong> tempat kegemaran, sejarah carian, tetapan dan perjalanan yang sedang berjalan disimpan dalam pelayar anda.</li>
        <li><strong>Carian yang gagal (tanpa nama):</strong> bila carian tidak menemui tempat, atau anda tutup carian tanpa memilih hasil, JalanGo mengira teks carian itu. Jika anda tekan “Tak jumpa?”, teks carian, keterangan dan lokasi pautan Google Maps yang anda tampal (jika ada) juga disimpan. Ia tidak dikaitkan dengan akaun, alamat IP atau lokasi anda, dan hanya digunakan oleh admin untuk membetulkan carian.</li>
        <li><strong>Cadangan tempat (pilihan, log masuk):</strong> bila anda tanda lokasi alamat yang tiada dalam peta, atau sahkan cadangan AI, kami simpan teks carian, nama, lokasi pin yang anda letak sendiri (atau teks carian mercu tanda AI, tanpa koordinat) dan akaun anda. Lokasi semasa anda dihantar untuk menyemak sama ada anda berada di tempat itu ("Ditanda di lokasi") tetapi tidak disimpan. Pengguna yang log masuk berdekatan (dalam 1 km) boleh nampak pin itu dan diminta mengesahkannya (Betul/Salah); undi mereka disimpan bersama akaun mereka, dan lokasi mereka hanya digunakan untuk semakan jarak (300 m), tidak disimpan. Diluluskan secara automatik selepas cukup pengesahan, atau oleh admin; selepas itu tempat itu (tanpa nama anda) muncul dalam carian semua pengguna. Dipadam bila akaun dipadam.</li>
        <li><strong>Semakan tempat (pilihan, log masuk):</strong> pada tempat daripada pangkalan data JalanGo (data OpenStreetMap), anda boleh jawab "Masih beroperasi", "Sudah tutup terus", "Lokasi salah" atau cadangkan nama. Kami simpan jawapan, nama yang dicadangkan dan akaun anda. Lokasi semasa anda dihantar hanya untuk menyemak sama ada anda dalam 300 m dari tempat itu; ia tidak disimpan (hanya tanda "berdekatan" ya/tidak). Jawapan tiga orang (sekurang-kurangnya seorang berada di tempat itu) boleh mengemas kini status tempat itu; yang lain disemak oleh admin, yang tidak nampak akaun anda dalam senarai semakan. Had 30 jawapan sehari. Dipadam bila akaun dipadam. Bila anda berhenti di peta (tidak bergerak, tidak menavigasi), app boleh bertanya "Adakah … di sini?" tentang tempat belum disahkan dalam 500 m: lokasi semasa anda dihantar untuk mencari tempat itu sahaja dan tidak disimpan.</li>
        <li><strong>Bantu semak tempat baharu (pilihan, log masuk):</strong> app juga boleh bertanya tentang tempat yang masih menunggu semakan dalam 500 m (contohnya nama masjid atau surau, atau sama ada sesebuah tempat itu klinik). Kami simpan jawapan, nama yang anda beri dan akaun anda; lokasi hanya untuk semakan 300 m dan tidak disimpan. Bila tiga orang memberi jawapan yang sama (sekurang-kurangnya seorang berada di tempat itu), tempat itu diluluskan atau ditolak secara automatik dan nama itu muncul dalam carian semua pengguna (tanpa nama anda). Admin melihat jawapan dan bilangannya, bukan siapa yang menjawab. Had 30 jawapan sehari. Dipadam bila akaun dipadam.</li>
        <li><strong>Kawasan saya (pilihan):</strong> rumah, tempat kerja, rumah ibu bapa atau mentua yang anda tetapkan di halaman Profil disimpan <strong>dalam telefon ini sahaja</strong>, bukan di pelayan kami. Bila anda membantu mengesahkan tempat di sekitarnya, app menghantar kawasan anggaran sahaja (dibundarkan ~1 km) untuk mencari soalan dan untuk menanda jawapan anda sebagai "penduduk kawasan"; ia tidak disimpan.</li>
        <li><strong>Maklum balas dan laporan salah guna:</strong> mesej yang anda hantar melalui “Send feedback” (termasuk email/telefon jika anda beri) dan laporan kandungan yang anda tandakan. Supaya balasan pasukan JalanGo boleh dipaparkan dalam app, telefon anda menyimpan satu kod rawak; kami hanya menyimpan cincangan (hash) kod itu bersama mesej anda, bukan kod itu sendiri. Balasan disimpan bersama mesej anda.</li>
        <li><strong>Teknikal:</strong> alamat IP dan maklumat permintaan direkod sementara oleh pelayan untuk keselamatan dan had penggunaan (anti-spam).</li>
      </Ul>
    ),
  },
  {
    title: 'Data daripada Google (Log masuk dengan Google)',
    body: (
      <>
        <p>Log masuk dengan Google adalah pilihan. Jika anda memilihnya, Google berkongsi dengan JalanGo hanya maklumat asas akaun yang anda benarkan:</p>
        <Ul>
          <li>
            <strong>Yang kami terima:</strong> nama, alamat email, gambar profil dan ID akaun Google (pengecam unik). Kami tidak meminta akses kepada Gmail, Kenalan, Kalendar, Drive, lokasi Google atau data Google lain.
          </li>
          <li>
            <strong>Tujuan:</strong> semata-mata untuk mencipta dan mengenal pasti akaun JalanGo anda, membolehkan anda log masuk, dan memaparkan nama serta gambar profil anda kepada anda sendiri (dan nama paparan pada sumbangan komuniti yang anda pilih untuk kongsi). Email digunakan untuk urusan akaun, menjawab permintaan anda, dan notis perkhidmatan yang penting (contohnya bila JalanGo terganggu dan sudah pulih). Kami tidak menghantar email pemasaran.
          </li>
          <li>
            <strong>Tidak dijual, tiada iklan:</strong> data Google anda tidak dijual, tidak digunakan untuk iklan atau profil pengiklanan, dan tidak digunakan untuk melatih model AI.
          </li>
          <li>
            <strong>Perkongsian:</strong> data ini disimpan oleh Supabase (penyedia pangkalan data dan log masuk kami) bagi pihak kami, dan tidak dikongsi dengan pihak lain kecuali jika dikehendaki oleh undang-undang.
          </li>
          <li>
            <strong>Simpanan dan pemadaman:</strong> disimpan selagi akaun anda wujud. Anda boleh memadam akaun di Profil → Padam akaun; data akaun anda dipadam serta-merta. Anda juga boleh menarik balik akses JalanGo di tetapan Akaun Google anda (Keselamatan → Apl pihak ketiga).
          </li>
          <li>
            Penggunaan maklumat yang diterima daripada API Google oleh JalanGo mematuhi <a href="https://developers.google.com/terms/api-services-user-data-policy" className="font-semibold text-jade-700 underline dark:text-jade-400">Dasar Data Pengguna Perkhidmatan API Google</a>, termasuk keperluan Penggunaan Terhad (Limited Use).
          </li>
        </Ul>
      </>
    ),
  },
  {
    title: 'Tujuan penggunaan',
    body: (
      <Ul>
        <li>Menyediakan peta, carian, laluan, navigasi dan amaran jalan raya.</li>
        <li>Memaparkan laporan, jalan pintas dan tempat komuniti kepada pengguna lain.</li>
        <li>Menguruskan akaun dan sejarah perjalanan anda.</li>
        <li>Membina maklumat trafik JalanGo sendiri daripada data tanpa nama (jika anda bersetuju).</li>
        <li>Mencegah spam dan penyalahgunaan (termasuk menyemak kandungan yang dilaporkan dan menggantung akaun yang melanggar terma), dan melindungi keselamatan perkhidmatan.</li>
      </Ul>
    ),
  },
  {
    title: 'Apa yang dipaparkan kepada umum',
    body: (
      <p>
        Laporan jalan raya, jalan pintas dan tempat yang anda kongsi boleh dilihat oleh semua pengguna, termasuk tanpa log masuk. Nama, email dan ID akaun anda <strong>tidak</strong> dipaparkan
        dan tidak boleh dibaca bersama kandungan ini, jadi orang lain tidak dapat mengumpul atau mengaitkan sumbangan anda. Undian anda tidak kelihatan kepada orang lain; hanya jumlahnya. Bagi jalan pintas, 300 m pertama dan terakhir dibuang secara automatik, dan bagi laluan komuniti, 1 km pertama dan terakhir, supaya lokasi rumah atau pejabat tidak terdedah. Jangan masukkan maklumat peribadi
        dalam nota atau ulasan.
      </p>
    ),
  },
  {
    title: 'Pihak ketiga yang memproses data',
    body: (
      <>
        <p>Kami tidak menjual data peribadi anda. Kami menggunakan penyedia berikut untuk menjalankan perkhidmatan:</p>
        <Ul>
          <li><strong>Supabase</strong>: pangkalan data dan log masuk (akaun, kandungan komuniti, sejarah perjalanan).</li>
          <li><strong>Mapbox</strong>: peta, carian tempat dan laluan. Menerima pertanyaan carian dan koordinat yang diperlukan.</li>
          <li><strong>OpenStreetMap (Photon, oleh Komoot)</strong>: carian tambahan untuk jalan, homestay dan kereta sewa apabila Mapbox kurang hasil. Menerima pertanyaan carian dan koordinat anggaran kawasan carian, melalui pelayan JalanGo (bukan terus dari telefon anda).</li>
          <li><strong>Pangkalan data tempat JalanGo (data OpenStreetMap, ODbL)</strong>: senarai tempat seperti bengkel, surau dan kedai makan (mula-mula di Kuala Langat) yang disimpan dalam pangkalan data JalanGo sendiri. Carian anda dipadankan di pelayan JalanGo; teks carian dan lokasi tidak dihantar ke pihak lain dan tidak disimpan untuk carian ini. "Sekitar sini" (tempat makan dan tempat menarik berdekatan) menghantar lokasi anggaran (~100 m) ke pelayan JalanGo untuk senarai itu sahaja; ia tidak disimpan.</li>
          <li><strong>Anthropic (Claude)</strong>: carian pintar. Bila carian tidak menemui apa-apa, teks carian itu sahaja (tanpa lokasi atau akaun) dihantar untuk dibetulkan (ejaan, singkatan), kemudian dicari semula di Mapbox/OpenStreetMap. <strong>Cari alamat dengan AI (log masuk sahaja):</strong> teks alamat dan lokasi anggaran anda (~1 km) dihantar; AI mencari di web melalui carian Anthropic (laman Google Maps disekat). Carian ini bermula sendiri bila JalanGo, Mapbox dan OpenStreetMap tidak menemui apa-apa, dan dikira dalam had harian anda. Jika AI menemui tempat itu, teks carian dan tempat yang ditemui (nama dan koordinat, tanpa akaun anda) disimpan untuk disemak admin supaya orang lain boleh menemuinya. <strong>Pembantu perjalanan (log masuk sahaja):</strong> soalan anda, beberapa mesej sebelumnya dalam perbualan itu, dan lokasi anggaran (~100 m) dihantar untuk dijawab; JalanGo tidak menyimpan perbualan, cuma mengira bilangan soalan sehari bagi setiap akaun (kunci tanpa nama). Anthropic tidak menggunakan data API untuk melatih model.</li>
          <li><strong>Netlify</strong>: pengehosan aplikasi dan pelayan API.</li>
          <li><strong>Sentry</strong>: laporan ralat (crash) aplikasi — jenis ralat, peranti/pelayar dan halaman, tanpa nama, email, alamat IP atau koordinat lokasi.</li>
          <li><strong>Google / Facebook</strong>: hanya jika anda memilih log masuk dengan mereka.</li>
        </Ul>
        <p>Setiap penyedia memproses data mengikut dasar privasi masing-masing.</p>
      </>
    ),
  },
  {
    title: 'Pemindahan data ke luar Malaysia',
    body: (
      <p>
        Data akaun dan komuniti disimpan di {LEGAL.dataRegion}. Penyedia peta dan pengehosan mungkin memproses data di negara lain, termasuk Amerika Syarikat. Dengan menggunakan
        JalanGo, anda memahami pemindahan ini diperlukan untuk menyediakan perkhidmatan.
      </p>
    ),
  },
  {
    title: 'Tempoh simpanan',
    body: (
      <Ul>
        <li>Laporan jalan raya tamat tempoh secara automatik (beberapa jam hingga 7 hari) dan tidak lagi dipaparkan.</li>
        <li>Data trafik tanpa nama dipadam selepas 30 hari.</li>
        <li>Rekod carian yang gagal dipadam 90 hari selepas kali terakhir carian itu dibuat.</li>
        <li>Permohonan pemandu JalanGo Ride dan dokumennya disimpan sehingga anda menarik balik permohonan atau memadam akaun.</li>
        <li>Sejarah perjalanan, jalan pintas dan tempat disimpan sehingga anda memadamnya atau memadam akaun.</li>
        <li>Data dalam peranti boleh dipadam bila-bila masa melalui app atau tetapan pelayar.</li>
      </Ul>
    ),
  },
  {
    title: 'Hak anda',
    body: (
      <>
        <p>Di bawah PDPA, anda berhak untuk:</p>
        <Ul>
          <li>meminta akses kepada dan pembetulan data peribadi anda;</li>
          <li>menarik balik persetujuan, contohnya mematikan data trafik tanpa nama di <strong>Profil → Privasi</strong>, atau menghentikan akses lokasi dalam tetapan telefon;</li>
          <li>memadam kandungan yang anda kongsi dan sejarah perjalanan dalam app;</li>
          <li>memadam akaun dan semua data berkaitan sendiri di <strong>Profil → Delete account</strong>, atau meminta kami memadamnya.</li>
        </Ul>
        <p>Untuk permintaan, hubungi <Contact lang="ms" />.</p>
      </>
    ),
  },
  {
    title: 'Keselamatan',
    body: (
      <p>
        Data dihantar melalui sambungan yang disulitkan (HTTPS). Akses pangkalan data dikawal dengan peraturan keselamatan peringkat baris (RLS) supaya pengguna hanya boleh
        mengakses data yang dibenarkan. Kunci rahsia disimpan di pelayan sahaja. Tiada sistem yang 100% selamat, tetapi kami mengambil langkah munasabah untuk melindungi data anda.
      </p>
    ),
  },
  {
    title: 'Kanak-kanak',
    body: <p>JalanGo tidak ditujukan kepada kanak-kanak di bawah 13 tahun. Pengguna bawah 18 tahun hendaklah menggunakan perkhidmatan dengan kebenaran ibu bapa atau penjaga.</p>,
  },
  {
    title: 'Perubahan dasar',
    body: <p>Kami mungkin mengemas kini dasar ini. Tarikh “Dikemas kini” di atas akan berubah, dan perubahan besar akan dimaklumkan dalam app.</p>,
  },
];

const en: LegalSection[] = [
  {
    title: 'Who we are',
    body: (
      <p>
        JalanGo is a navigation and road-community app for users in Malaysia, operated by <strong>{LEGAL.operator}</strong> (SSM registration no. {LEGAL.registration}), {LEGAL.address} (“we”). This policy explains the personal data we
        process, in line with Malaysia’s Personal Data Protection Act 2010 (PDPA). Contact: <Contact lang="en" />.
      </p>
    ),
  },
  {
    title: 'Data we collect',
    body: (
      <Ul>
        <li><strong>Account:</strong> email, name (if given) and, if you sign in with Google or Facebook, the basic profile they share (name, email, profile picture). The profile picture is shown only to you on the Profile page, loaded straight from Google/Facebook; JalanGo does not copy it.</li>
        <li><strong>Location:</strong> your device GPS is used in the app to show the map, find nearby places and navigate. For search and routing, coordinates (start, destination and waypoints) are sent to our server and the map provider. If you paste a Google Maps link, our server opens that link (without your details) to read its location.</li>
        <li><strong>Voice search (optional):</strong> when you tap the microphone, your voice is turned into text by your phone’s browser (e.g. Google in Chrome or Apple in Safari). JalanGo only receives that text to search for places and never records or stores your voice.</li>
        <li><strong>JalanGo Ride (DEMO, /demo/ride and /demo/driver):</strong> a prototype for demonstration only, with no real service or payment. When you book, we store with your account: the service type (airport, point-to-point, hourly or multi-stop), pickup point, destination or list of places to visit, vehicle category, scheduled time (if any), flight number and number of bags (if you enter them), demo fare estimate, a 4-digit PIN to start the trip, booking status and the rating you give. A booking is offered to one nearest demo driver at a time; that driver sees the pickup, destination and service details (not your name or account). When you are online as a demo driver, your category, vehicle, demo plate, operator name (optional) and phone position (every 5 seconds) are stored; only the passenger of the booking you accepted sees that position and your average rating. Going offline clears the last position. You can see your own booking history. <strong>Fare negotiation (demo):</strong> to give a recommended fare, the JalanGo server routes your booking itself and stores the quote (pickup, destination, stops, distance, duration and toll estimate) with your account; quotes are deleted after a day. Every offer and counter-offer (amount, which side made it, round, status and time), the agreed fare, tolls and the demo commission are stored with the booking. A driver sees only the offers in their own negotiation, without your name or account. No payment is made and no commission is collected. Demo bookings and their offers are deleted after 30 days.</li>
        <li><strong>JalanGo Ride payments (pilot):</strong> passengers pay the fare <strong>directly to the driver</strong> by the driver's DuitNow QR or in cash; JalanGo does not receive or hold the fare and does not store passengers' bank details. Drivers give their DuitNow QR (bank, and/or an e-wallet such as Touch 'n Go) in their application; the app reads the QR on the driver's phone and we keep only the QR text and the account name printed in it (not the picture). Passengers of that driver's bookings see the QR and account name once the trip starts, so they can pay. For each trip we keep the amount paid, the method (QR/cash), the time, and JalanGo's commission (9%), which drivers settle weekly to Circuit Tree Labs Services; settlements are recorded by an admin. These records are kept with the booking (30 days) and settlement records are kept for accounting.</li>
        <li><strong>JalanGo Ride safety (SOS and reports):</strong> during or after a trip, the passenger or the driver can tap "Send SOS" or report a problem. We keep the kind of report, any details given, your approximate location (rounded to about 10 m), the time, who reported (passenger or driver), your account (for follow-up) and the trip details (vehicle, plate, pickup and destination). Reports are only seen by JalanGo admins (with two-step verification) and are kept as safety records even after the booking is deleted; they are deleted when your account is deleted. Your <strong>emergency contact</strong> (name and phone) is kept on your phone only; the WhatsApp button sends the trip details and your location straight from your phone to that contact, not through JalanGo. Drivers can rate passengers 1–5 stars after a trip; the rating is kept with the booking.</li>
        <li><strong>Support JalanGo (optional):</strong> contributions are made straight from your bank or e-wallet app by DuitNow QR to Circuit Tree Labs Services. The JalanGo app does not receive or store your bank details. As with any DuitNow transfer, our bank shows the payer's name, the amount and the time on the company's statement; we use this for accounting records only. Your phone remembers whether you tapped "Don't ask again" (on the device only).</li>
        <li><strong>JalanGo Ride trip chat and cancellations:</strong> the passenger and the driver of a booking can exchange text messages (for example to meet at the airport). Messages are kept with the booking, with the time and the side that sent them (passenger or driver), without names or account ids; only that booking's passenger and driver can read them, while the booking is open and for up to 1 hour after it ends. When a booking is cancelled, we keep who cancelled and why (for example "changed my mind" or "passenger didn't show up"). Messages and cancellation reasons are deleted with the booking after 30 days, or when the account is deleted.</li>
        <li><strong>JalanGo Ride driver applications (pilot, optional, signed in, /pemandu):</strong> when you apply to be a pilot driver, we keep with your account: full name, phone number, the area you live in, vehicle category, model, year and plate number, expiry dates of your driving licence, PSV licence, e-hailing vehicle permit (EVP), insurance and PUSPAKOM (if any), the application status and review notes. Documents you upload (MyKad, licences, PSV, EVP, grant, insurance, PUSPAKOM and others) are stored in <strong>private</strong> storage under a random application number (not your account id); photos are shrunk and their EXIF data removed before upload. These details and documents are <strong>only visible to you and JalanGo admins (with two-step verification)</strong>, and are only used to check that you can drive with us and to contact you about the pilot. Every admin decision is logged. Once the pilot starts, passengers on your bookings will see the approved car model and plate number (not your documents, phone number or full name). You can withdraw your application at any time at /pemandu: the application and all documents are deleted for good. Everything is also deleted when you delete your account.</li>
        <li><strong>JalanGo Driver app (Android/iOS, for drivers only):</strong> the app shows the jalango.my driver mode. <strong>Only while you are online</strong>, it keeps sending your phone's location to JalanGo even with the app in the background or the screen off, so nearby passengers can book and see you arrive; Android shows a fixed notification while this runs. The location is used the same way as driver mode in the browser (your current position for bookings, not your trip history). When you go offline or close the app, location sharing stops. The app also keeps the screen on while you are online and shows phone notifications for new booking offers (made on your phone; no notification token is sent to us). Sign-in in the app is by email and password only.</li>
        <li><strong>Content you share:</strong> road reports (type, note, location, time), votes, shortcuts, community routes, accident records, places you recommend, and "Still happening?" (Yes/No) confirmations of warning areas.</li>
        <li><strong>Accident records and photos (optional):</strong> the location, date, time of day, vehicles, casualty status and note you enter are shown to all users without your name. Photos are stored privately and only shown after an admin reviews them. Approved photos are sent by the JalanGo server through a link that holds only the record’s number, not your account ID or the file’s location. GPS and camera details are removed from the photo on your phone before upload. You can delete your own records.</li>
        <li><strong>Trip history:</strong> destination, times, distance, duration and rating — on your device, and in your account if signed in. <strong>The GPS trace of a trip stays on your device</strong> and is only shared if you choose to share a shortcut or community route. A community route also shows the date and the actual duration of that trip. Routes you save (Saved → Routes) also stay on your device only.</li>
        <li><strong>Following a transit trip:</strong> when you tap "Start this trip", that train/bus option and your current step are kept on your device only (so the trip carries on after a reload). Your GPS position is compared with the train line on your phone and is not sent anywhere. Deleted when you end the trip, or a few hours after the arrival time.</li>
        <li><strong>Business operators (optional):</strong> if you register a homestay, car rental, food business or shop & service, we keep the business details (name, area, phone, SSM, APAD licence and insurance details) and verification documents (e.g. IC, proof of ownership, premises photo, licence, halal certificate). Documents are stored privately, only visible to you and JalanGo admins, and only used to verify your business. Photos are shrunk and location data is removed before upload. Approved listing photos are sent to customers by the JalanGo server through a link that holds only the photo’s number, not your account ID or the file’s location. You can delete your own documents; all verification documents are also deleted from storage when you delete your account. If you tap "This is my business" on a map place, that place is kept on your phone until you create the listing, which is then linked to it for admin review. For business owners’ statistics, JalanGo counts how often a listing shows in search and how often its pin is tapped, once a day per device with the same random ID as the usage count; the search text, account and location are not sent.</li>
        <li><strong>Anonymous usage count:</strong> each phone or browser gets a random ID made on the device, and JalanGo records once a day that this ID opened the app (and whether it is installed on the home screen). It is not linked to your account, IP address or location, and is only used to count active users. While the app is open, the same ID is also sent about every 2 minutes with the state "open" or "navigating" (no location or destination; only the latest state is kept) so we know how many people are using JalanGo at that moment. When you start navigating and when you arrive, the app sends a "start" or "arrive" count with only the destination’s state (worked out on your phone), with no device ID, account, coordinates or place name. These are kept as daily totals per state, and admins only see a state with 3 or more navigations. When the app warns you of a road report ahead during navigation, it adds 1 to that report’s “drivers warned” count, sending only the report ID (no device ID, account, location or time). The person who reported it sees these totals, with their number of reports and confirmations, in their Profile. <strong>Where you came from:</strong> on your first visit only, with the same random ID, we record the channel that brought you (e.g. Google, TikTok, WhatsApp, another site or direct), the marketing campaign (UTM tags in the link), the referring site’s domain name and the first page you opened. We don’t store ad click IDs, full URLs, IP or location. New account and business sign-ups are counted as daily totals per channel only, with no link between device and account. This data is kept for 13 months (daily totals without IDs: 36 months) and is only used to measure marketing channels. You can turn it off in Profile → Privacy → "Count this device in statistics".</li>
        <li><strong>Anonymous traffic data (optional):</strong> if you agree, speed and position while navigating are sent <strong>without your account</strong>, under a random trip ID. Positions within 300 m of the start and destination are never sent.</li>
        <li><strong>Live location sharing (optional):</strong> if you start sharing, your latest position, speed, direction, destination and ETA are visible to anyone with the link until you stop or it expires (12 hours max). While navigating, they also see a traffic status (if you move under 15 km/h for over 2 minutes) and an estimated delay; for this your app re-checks traffic to the destination every 5 minutes. Only the latest position is stored — no history — and it is deleted as soon as sharing stops. Someone viewing the link can choose a “near me” arrival alert: their own location is only used on their phone to work out the distance and is never sent to you, JalanGo or anyone.</li>
        <li><strong>Driver mode (optional):</strong> if you turn on Driver mode when sharing your live location, anyone with that link also sees your vehicle, plate number, WhatsApp number (if given) and the name of the next stop from your itinerary. The phone number is deleted as soon as sharing stops. Your vehicle details and number are also kept on your device for next time.</li>
        <li><strong>Convoy (optional):</strong> if you start or join a convoy, your display name, colour, latest position, speed, direction, ETA and arrival status are visible to <strong>that convoy’s members only</strong>. Only the latest position is stored (no history). It is deleted when you leave, are removed by the leader, or the convoy is ended; convoys end on their own after 12 hours. The convoy name and member list remain until the account is deleted. <strong>Convoy chat:</strong> messages (and, for quick calls such as "Fuel stop", your position at the time) are visible to the convoy’s members only. They are deleted when the leader ends the convoy; if it ends on its own after 12 hours, they are hidden at once and deleted shortly after.</li>
        <li><strong>“Don’t overtake” alerts (experimental, optional):</strong> if switched on, while navigating your position, heading and speed are exchanged live with nearby JalanGo drivers under a random per-trip ID. This data is not stored in our database.</li>
        <li><strong>On your device only:</strong> favourites, search history, settings and the trip in progress are stored in your browser.</li>
        <li><strong>Searches that didn’t work (anonymous):</strong> when a search finds nothing, or you close it without picking a result, JalanGo counts that search text. If you tap “Tak jumpa?”, the search text, your details and the location of a Google Maps link you paste (if any) are also kept. None of it is linked to your account, IP address or location, and it is only used by admins to fix search.</li>
        <li><strong>Place suggestions (optional, signed in):</strong> when you mark where an address that isn’t on the map is, or confirm an AI suggestion, we keep the search text, the name, the pin you placed yourself (or the AI landmark’s search text, without coordinates) and your account. Your current position is sent to check whether you are at the spot ("Marked on site") but is not kept. Signed-in people nearby (within 1 km) may see the pin and be asked to confirm it (Yes/No); their votes are kept with their account, and their position is only used for the distance check (300 m), not kept. It is approved automatically after enough confirmations, or by an admin; then the place (without your name) shows up in everyone’s search. Deleted when your account is deleted.</li>
        <li><strong>Place checks (optional, signed in):</strong> on places from the JalanGo database (OpenStreetMap data) you can answer "Still in business", "Closed for good", "Wrong place" or suggest a name. We keep the answer, the suggested name and your account. Your current position is sent only to check whether you are within 300 m of the place; it is not kept (only a yes/no "nearby" mark). Answers from three people (at least one of them at the place) can update the place’s status; the rest are reviewed by an admin, who does not see your account in the review list. Up to 30 answers a day. Deleted when your account is deleted. When you are stopped on the map (not moving, not navigating), the app may ask "Is … here?" about an unconfirmed place within 500 m: your current position is sent only to find that place and is not kept.</li>
        <li><strong>Help check new places (optional, signed in):</strong> the app may also ask about places still waiting for review within 500 m (for example the name of a mosque or prayer room, or whether a place is a clinic). We keep the answer, the name you give and your account; your position is only used for the 300 m check and is not kept. When three people give the same answer (at least one of them at the place), the place is approved or rejected automatically and the name shows up in everyone’s search (without your name). Admins see the answers and how many, not who answered. Up to 30 answers a day. Deleted when your account is deleted.</li>
        <li><strong>My areas (optional):</strong> the home, work, parents’ or in-laws’ home you set on the Profile page is kept <strong>on this phone only</strong>, not on our servers. When you help confirm places around them, the app sends only a rough area (rounded to ~1 km) to find questions and to mark your answer as "lives or works around"; it is not kept.</li>
        <li><strong>Feedback and abuse reports:</strong> messages you send via “Send feedback” (including an email/phone if you give one) and content you flag. So the JalanGo team’s reply can show in the app, your phone keeps a random code; we store only a hash of that code with your message, never the code itself. Replies are stored with your message.</li>
        <li><strong>Technical:</strong> IP address and request details are logged temporarily by our servers for security and rate limiting (anti-spam).</li>
      </Ul>
    ),
  },
  {
    title: 'Data from Google (Sign in with Google)',
    body: (
      <>
        <p>Signing in with Google is optional. If you choose it, Google shares with JalanGo only the basic account information you allow:</p>
        <Ul>
          <li>
            <strong>What we receive:</strong> your name, email address, profile picture and Google account ID (a unique identifier). We do not request access to Gmail, Contacts, Calendar, Drive, Google location or any other Google data.
          </li>
          <li>
            <strong>Why:</strong> only to create and identify your JalanGo account, let you sign in, and show your name and profile picture to you (and the display name on community contributions you choose to share). Your email is used for account matters, to answer your requests, and for important service notices (for example when JalanGo was down and is back). We don’t send marketing email.
          </li>
          <li>
            <strong>Never sold, no ads:</strong> your Google data is not sold, not used for advertising or ad profiles, and not used to train AI models.
          </li>
          <li>
            <strong>Sharing:</strong> it is stored by Supabase (our database and sign-in provider) on our behalf, and is not shared with anyone else unless the law requires it.
          </li>
          <li>
            <strong>Retention and deletion:</strong> kept while your account exists. You can delete your account in Profile → Delete account; your account data is deleted right away. You can also remove JalanGo’s access in your Google Account settings (Security → Third-party apps).
          </li>
          <li>
            JalanGo’s use of information received from Google APIs adheres to the{' '}
            <a href="https://developers.google.com/terms/api-services-user-data-policy" className="font-semibold text-jade-700 underline dark:text-jade-400">Google API Services User Data Policy</a>, including the Limited Use requirements.
          </li>
        </Ul>
      </>
    ),
  },
  {
    title: 'How we use it',
    body: (
      <Ul>
        <li>To provide maps, search, routes, navigation and road alerts.</li>
        <li>To show reports, shortcuts and community places to other users.</li>
        <li>To manage your account and trip history.</li>
        <li>To build JalanGo’s own traffic information from anonymous data (if you agree).</li>
        <li>To prevent spam and abuse (including reviewing reported content and suspending accounts that break the terms) and keep the service secure.</li>
      </Ul>
    ),
  },
  {
    title: 'What is public',
    body: (
      <p>
        Road reports, shortcuts and places you share are visible to all users, including people who aren’t signed in. Your name, email and account ID are <strong>not</strong> shown
        and cannot be read with this content, so others cannot collect or link your contributions. Your votes are not visible to others; only the totals are. For shortcuts the first and last 300 m, and for community routes the first and last 1 km, are removed automatically so your home or office isn’t revealed. Please don’t put personal information in notes or reviews.
      </p>
    ),
  },
  {
    title: 'Third parties that process data',
    body: (
      <>
        <p>We do not sell your personal data. We use these providers to run the service:</p>
        <Ul>
          <li><strong>Supabase</strong> — database and sign-in (accounts, community content, trip history).</li>
          <li><strong>Mapbox</strong> — maps, place search and routing; receives search queries and the coordinates needed.</li>
          <li><strong>OpenStreetMap (Photon, by Komoot)</strong> — extra search for streets, homestays and car rentals when Mapbox finds few; receives the search text and approximate search coordinates, via the JalanGo server (not directly from your phone).</li>
          <li><strong>JalanGo place database (OpenStreetMap data, ODbL)</strong> — places such as workshops, prayer rooms and food stalls (Kuala Langat first) kept in JalanGo’s own database. Your search is matched on the JalanGo server; the search text and location are not sent to anyone else and are not stored for this search. "Around here" (places to eat and things to see nearby) sends an approximate location (~100 m) to the JalanGo server for that list only; it is not stored.</li>
          <li><strong>Anthropic (Claude)</strong> — smart search. When a search finds nothing, only that search text (no location or account) is sent to be corrected (spelling, short forms), then searched again on Mapbox/OpenStreetMap. <strong>AI address finder (signed-in only):</strong> the address text and your approximate location (~1 km) are sent; the AI searches the web through Anthropic’s search (Google Maps pages are excluded). This search starts by itself when JalanGo, Mapbox and OpenStreetMap find nothing, and counts towards your daily limit. If the AI finds the place, the search text and the place found (name and coordinates, without your account) are kept for an admin to review so others can find it too. <strong>Trip assistant (signed-in only):</strong> your question, the few earlier messages in that conversation and your approximate location (~100 m) are sent to be answered; JalanGo doesn’t store conversations, it only counts questions per account per day (anonymous key). Anthropic does not use API data to train its models.</li>
          <li><strong>Netlify</strong> — hosting of the app and API server.</li>
          <li><strong>Sentry</strong> — app crash reports: the error, device/browser and page, without your name, email, IP address or location coordinates.</li>
          <li><strong>Google / Facebook</strong> — only if you choose to sign in with them.</li>
        </Ul>
        <p>Each provider processes data under its own privacy policy.</p>
      </>
    ),
  },
  {
    title: 'Transfers outside Malaysia',
    body: (
      <p>
        Account and community data is stored in {LEGAL.dataRegion}. Map and hosting providers may process data in other countries, including the United States. By using JalanGo you
        understand these transfers are needed to provide the service.
      </p>
    ),
  },
  {
    title: 'How long we keep data',
    body: (
      <Ul>
        <li>Road reports expire automatically (hours to 7 days) and are no longer shown.</li>
        <li>Anonymous traffic data is deleted after 30 days.</li>
        <li>Records of searches that didn’t work are deleted 90 days after that search was last made.</li>
        <li>JalanGo Ride driver applications and their documents are kept until you withdraw the application or delete your account.</li>
        <li>Trip history, shortcuts and places are kept until you delete them or your account.</li>
        <li>On-device data can be cleared at any time in the app or your browser settings.</li>
      </Ul>
    ),
  },
  {
    title: 'Your rights',
    body: (
      <>
        <p>Under the PDPA you may:</p>
        <Ul>
          <li>request access to and correction of your personal data;</li>
          <li>withdraw consent — e.g. turn off anonymous traffic data in <strong>Profile → Privacy</strong>, or stop location access in your phone settings;</li>
          <li>delete content you shared and your trip history in the app;</li>
          <li>delete your account and all linked data yourself in <strong>Profile → Delete account</strong>, or ask us to.</li>
        </Ul>
        <p>For requests, contact <Contact lang="en" />.</p>
      </>
    ),
  },
  {
    title: 'Security',
    body: (
      <p>
        Data is sent over encrypted connections (HTTPS). Database access is controlled by row-level security rules so users can only reach data they’re allowed to. Secret keys are
        kept on the server only. No system is 100% secure, but we take reasonable steps to protect your data.
      </p>
    ),
  },
  {
    title: 'Children',
    body: <p>JalanGo is not directed at children under 13. Users under 18 should use the service with a parent’s or guardian’s permission.</p>,
  },
  {
    title: 'Changes to this policy',
    body: <p>We may update this policy. The “Last updated” date above will change, and significant changes will be announced in the app.</p>,
  },
];

/** Both languages; also rendered into the static privacy.html at build time. */
export const PRIVACY_CONTENT: Record<Lang, LegalSection[]> = { ms, en };
export const PRIVACY_TITLE: Record<Lang, string> = { ms: 'Dasar Privasi', en: 'Privacy Policy' };

export function PrivacyPage() {
  return <LegalPage title={PRIVACY_TITLE} content={PRIVACY_CONTENT} />;
}
