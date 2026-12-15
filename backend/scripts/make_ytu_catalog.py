"""Build docs/catalogs/ytu-bilgisayar-muhendisligi-2026-2027-bahar.json – a REAL course list with MADE-UP times.

Course codes, names, hours, local credits, elective pools and prerequisites are the public facts of YTU's
"Bilgisayar Mühendisliği Lisans Programı (%30 İngilizce)" on bologna.yildiz.edu.tr (program 550), read on
15 Dec 2026. Only the spring (Bahar) compulsory courses plus the elective pools are included, because that is
what a student plans in the 2026-2027 spring term.

NOT real: sections, days, times and seats. YTU publishes those per term in its student system, behind a login,
so they are generated here (deterministically) only to test the planner. No instructor names (personal data).

Run from backend/:  uv run python scripts/make_ytu_catalog.py
"""

import json
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "docs" / "catalogs" / "ytu-bilgisayar-muhendisligi-2026-2027-bahar.json"

# CODE | Name | theory | practice | lab | local credit   (from the Müfredat tab)
COMPULSORY = {
    1: """BLM1031|Yapısal Programlama|3|0|2|4
FIZ1951|Mühendisler için Yarıiletken Fiziği|3|0|0|3
BLM1022|Sayısal Analiz|3|0|0|3
MAT1072|Matematik 2|3|2|0|4
BLM1033|Devre Teorisi ve Elektronik Devreler|3|0|2|4
MDB1032|İleri İngilizce 2|3|0|0|3""",
    2: """BLM2512|Veri Yapıları ve Algoritmalar|3|0|2|4
BLM2022|Bilgisayar Organizasyonu|3|0|0|3
BLM2041|Bilgisayar Mühendisleri için Sinyaller ve Sistemler|3|0|0|3
BLM2042|Sistem Analizi ve Tasarımı|2|0|0|2
BLM2502|Hesaplama Kuramı|3|0|0|3
BLM1992|İş Sağlığı ve Güvenliği 2|2|0|0|2""",
    3: """BLM3051|Veri İletişimi ve Bilgisayar Ağları|3|0|0|3
BLM3010|Bilgisayar Projesi|2|2|0|3
BLM3722|Yazılım Mühendisliği|3|0|0|3
BLM3510|Yapay Zeka|3|0|0|3
BLM4002|Mesleki Staj|0|0|0|0""",
    4: """BLM9000|Bitirme Çalışması|0|8|0|4
ATA1032|Atatürk İlkeleri ve İnkılâp Tarihi 2|2|0|0|0
TDB1032|Türkçe 2|2|0|0|0""",
}

# Prerequisites ("Önkoşullar") from each course's own Bologna page; the others say "Yok" (none).
PREREQUISITES = {
    "BLM2022": ["BLM2611"],
    "BLM2041": ["BLM2642"],
    "BLM2512": ["BLM1011"],
    "BLM3010": ["BLM2042"],
    "BLM3722": ["BLM2042"],
    "BLM9000": ["BLM3010"],
}

# No weekly class time: internship and the graduation project.
NO_CLASS_TIME = {"BLM4002", "BLM9000"}

ELECTIVE_POOLS = {
    "Mesleki Seçmeli": """MTH4710|Yazılım Sektöründe Çevik Dönüşüm ve Uygulama Pratikleri|3|0|0|3
BLM3140|Veri Tabanı Sistemlerinin İç Yapısı|3|0|0|3
BLM3855|Sağlıkta Yapay Zekâ Uygulamaları|3|0|0|3
BLM3110|Bilgisayar Mühendisliğinde Özel Konular 1|3|0|0|3
BLM3630|Bilgisayar Mühendisliğinde Özel Konular 2|3|0|0|3
BLM3320|Bilgisayar Mühendisliğinde Özel Konular 3|3|0|0|3
BLM3120|Bilgiye Erişim ve Arama Motorları|3|0|0|3
BLM3130|Oyun Geliştirmeye Giriş|3|0|0|3
BLM3520|Mobil Programlamaya Giriş|3|0|0|3
BLM3580|Sistem Programlama|3|0|0|3
BLM3590|İstatistiksel Veri Analizi|3|0|0|3
BLM3620|Sayısal İşaret İşleme|3|0|0|3
BLM3720|Bilgisayar Grafiğine Giriş|3|0|0|3
BLM3750|Dosya Düzenleme|3|0|0|3
BLM3760|Uzman Sistemlere Giriş|3|0|0|3
BLM3780|Veritabanı Sistemlerinin Gerçekleştirilmesi|3|0|0|3
BLM3810|Biyoenformatiğe Giriş|3|0|0|3
BLM4110|Örün Servisleri ve Servis Odaklı Mimari|3|0|0|3
BLM4120|Büyük Veri İşleme ve Analizi|3|0|0|3
BLM4130|Biçimsel Diller ve Soyut Makineler|3|0|0|3
BLM4500|Geniş Ölçekli Sistemler için İşletim Sistemi Mimarileri|3|0|0|3
BLM4520|Yapay Sinir Ağlarına Giriş|3|0|0|3
BLM4530|Bulanık Mantık|3|0|0|3
BLM4540|Görüntü İşleme|3|0|0|3
BLM4580|Doğal Dil İşlemeye Giriş|3|0|0|3
BLM4610|Bilgisayar Mimarisi|3|0|0|3
BLM4710|Yönetim Bilgi Sistemleri|3|0|0|3
BLM4760|Dağıtık Sistemler|3|0|0|3
BLM4770|Yazılım Kalite ve Test Süreci|3|0|0|3
BLM4780|Veri Tabanı Sistemlerinde Güncel Konular|3|0|0|3
BLM4800|Veri Madenciliğine Giriş|3|0|0|3
BLM4830|Robot Teknolojisine Giriş|3|0|0|3
BLM4860|Derleyici Tasarımı|3|0|0|3
BLM4900|İleri Ağ Programlama|3|0|0|3
BLM4920|Gerçek Zamanlı Bilgisayar Sistemleri|3|0|0|3
BLM4992|İşletmede Mesleki Eğitim 1|3|0|0|3
BLM4993|İşletmede Mesleki Eğitim 2|3|0|0|3
BLM4994|İşletmede Mesleki Eğitim 3|3|0|0|3
BLM2021|Alt Seviye Programlama|3|0|0|3
BLM3022|Ağ Teknolojileri|3|0|0|3
BLM4011|Bilişim Sistemleri Güvenliği|3|0|0|3
BLM4021|Gömülü Sistemler|3|0|0|3
BLM4590|Ayrık Olay Simülasyonu|3|0|0|3
BLM3740|Yöneylem Araştırması|3|0|0|3
BLM4140|Kablosuz ve Mobil Ağlar|3|0|0|3
MTH4700|Çevik Yaklaşımlarla Yazılım Geliştirme|3|0|0|3
BLM3730|Blokzincir Temelleri|3|0|0|3""",
    "Mesleki Seçmeli 2": """BLM4991|Çok Disiplinli Tasarım Projesi|0|2|0|1""",
    "Sosyal Seçmeli": """IKT3322|Ekonomi Politikaları|3|0|0|3
IKT3562|Türk İdare Tarihi|3|0|0|3
ISL2301|Pazarlama|3|0|0|3
ISL3522|Uluslararası Pazarlama|3|0|0|3
ISL3230|Nicel Karar Verme Teknikleri 1|3|0|0|3
ISL4611|Örgütsel Etik|3|0|0|3
ISL3660|İşletmelerde İletişim|3|0|0|3
ISL3930|Davranışsal Açıdan Kurumsal İtibar|3|0|0|3
ISL3040|Örgütlerde Takım Oluşturma ve Geliştirme|3|0|0|3
ISL4851|İşletmelerde İnovasyon Yönetimi|3|0|0|3
ISL4640|Girişimcilik|3|0|0|3
ISL3912|İnsan Kaynakları Yönetimi (İşletme)|3|0|0|3
ISL1611|İşletme Bilimine Giriş|3|0|0|3
ISL4420|Satış Yönetimi|3|0|0|3
ISL3621|Üretim Yönetimi|3|0|0|3
ISL4860|Tüketici Davranışı|3|0|0|3
ISL1622|Davranış Bilimi|3|0|0|3
ISL1711|Hukukun Genel Kavramları|3|0|0|3
ISL4760|Finansal ve Maliyet Muhasebesi|3|0|0|3
ISL3631|Kariyer ve Çalışma Psikolojisi|3|0|0|3""",
    "Üniversite Mesleki Seçmeli": """YZM4015|Yapay Zekaya Giriş|3|0|0|3
BYM4721|Biyomühendislikte Nanoteknoloji|3|0|0|3
SBU3001|Uluslararası İlişkilerde Temel Konular|3|0|0|3
IKT3610|Enerji ve Doğal Kaynaklar Ekonomisi|3|0|0|3
EHM4370|Mikroişlemcili Sistem Tasarımı|3|0|0|3
EHM4220|Uydu Haberleşmesi|3|0|0|3
EHM4270|Hücresel Haberleşme Sistemleri 1|3|0|0|3
GIM4322|Enerji Ekonomisi|3|0|0|3
GIM4392|Mühendislik Ekonomisi|3|0|0|3
KIM3557|Çevre Kimyası ve Teknolojisi|3|0|0|3
KMM3561|Teknik İletişim|3|0|0|3
CEV4501|Doğal Arıtma|3|0|0|3
MAK4482|Endüstriyel Otomasyon|3|0|0|3
CEV4111|Çevre ve Halk Sağlığı|3|0|0|3
HRT4332|Navigasyon ve Kinematik Konumlama|3|0|0|3
MIM4341|Sinemada Mekan ve Tarih|3|0|0|3
ELM4010|Akıllı Şebekelere Giriş|3|0|0|3
SBP1300|Kent Okumaları|3|0|0|3
SBP4310|Katılımcı Kent Yönetiminde Proje Yönetim Süreci|3|0|0|3
KVK4412|Cultural Heritage Management|3|0|0|3
BME4142|Physiological Control Systems|3|0|0|3
IKT3820|Sosyal Politikalar İktisadı|3|0|0|3
ISL3940|Temel Aktüerya Matematiği|3|0|0|3
INS3841|İnşaat Mevzuatına Giriş|3|0|0|3
BLM4400|Bilgisayar Mühendisliğinde Güncel Konular|3|0|0|3
BLM1012|Yapısal Programlamaya Giriş|3|0|0|3
BME4110|Mühendisler için Kuantum Fiziği|3|0|0|3
TDE3557|Modern Türk Edebiyatında Edebi Tartışmalar|3|0|0|3
MTM4711|Matematiksel Modelleme|3|0|0|3
ELM4071|Mühendislikte Sayısal Yöntemler ve Uygulamaları|3|0|0|3
KOM4760|Mühendislikte Temel Optimizasyon Kavramları|3|0|0|3
KOM4770|İmalat Teknikleri|3|0|0|3
GMI3850|Gemi Kaynaklı Deniz Kirliliği|3|0|0|3
GMI3860|Yapı Dinamiği|3|0|0|3
IST3557|İstatistik ve Bilimsel Düşünme|3|0|0|3
MAT3557|Şifreleme|3|0|0|3
FIZ3557|Hayatın İçinde Fizik|3|0|0|3
MBG3557|Evrim ve Moleküler Ekoloji|3|0|0|3
MEM4131|Malzeme Dünyası|3|0|0|3
KVK4422|Müzecilik ve Müzeografi|3|0|0|3
GDM4309|Gıda Okur Yazarlığı|3|0|0|3
MKT4403|Mekatronik Sistem Entegrasyonu|3|0|0|3
END4393|Risk Yönetimi|3|0|0|3""",
    "Üniversite Sosyal Seçmeli": """BED3011|Basketbol Temel Teknik Eğitimi|3|0|0|3
BED3041|Futbol ve Temel Hareket Öğretimi|3|0|0|3
BED4031|Halk oyunları Temel Figür Eğitimi|3|0|0|3
BED3051|Hentbol Temel Teknik Eğitimi|3|0|0|3
BED3012|Korfbol Temel Teknik Eğitimi|3|0|0|3
BED4022|Tenis Teknik ve Taktik Eğitimi|3|0|0|3
BED3042|Voleybolda Temel Teknik Eğitimi|3|0|0|3
BED4032|Temel Yüzme Teknikleri Eğitimi|3|0|0|3
TRO2261|Türkçe Öğretiminde Edebi Metinler|3|0|0|3
SNF2112|Türkiye Coğrafya ve Jeopolitiği|3|0|0|3
ISL2560|Halkla İlişkiler (İİBF)|3|0|0|3
ISL2710|Aile İşletmeleri ve Kurumsallaşma|3|0|0|3
ISL2630|Takım Kurma ve Geliştirme|3|0|0|3
ISL2901|Doğrudan Pazarlama|3|0|0|3
ISL2760|İşletme Lojistiğinin Temelleri|3|0|0|3
SBP2031|Şehir Ekonomisi|3|0|0|3
ITB2040|Ekonomi Politikaları ve Uygulamaları|3|0|0|3
ITB3330|Çevre ve Ekoloji|3|0|0|3
ITB2090|Demokrasi Kültürünün İlke ve Kurumları|3|0|0|3
ITB3150|Tarih ve Sinema|3|0|0|3
ITB3020|Felsefeye Giriş|3|0|0|3
ITB3040|20. Yüzyılda Siyasal Gelişmeler-Toplumsal Hareketler|3|0|0|3
ITB3270|İstanbul: Dün, Bugün ve Yarın|3|0|0|3
ILT1611|Fotoğraf Teknikleri|3|0|0|3
ITB3260|Kültürel Çalışmalar ve Kimlik|3|0|0|3
ITB3420|Osmanlı Devletinin Toplumsal Yapısı|3|0|0|3
ITB3210|Çağdaş Toplum ve İletişim|3|0|0|3
ITB3220|Modernite ve Tüketim Toplumu|3|0|0|3
ITB3130|Siyasal İdeolojiler: Kuram ve Tarih|3|0|0|3
ITB2080|Toplumsal Dönüşüm Sürecinde Kadın|3|0|0|3
ISL2170|Muhasebe Organizasyonu|3|0|0|3
ITB3010|Sosyoloji|3|0|0|3
ITB3550|İnsan Hakları|3|0|0|3
ITB3560|Siyaset Felsefesi|3|0|0|3
ITB3570|Eğitim Felsefesi|3|0|0|3
ITB3390|Dünya Uygarlıkları|3|0|0|3
ITB2030|Bilim Felsefesi|3|0|0|3
ITB4100|Toplumsal Yapılar ve Tarihsel Dönüşümler|3|0|0|3
ILT1621|Grafik Tasarım Araçları|3|0|0|3
SBP2082|Şehir Sosyolojisi|3|0|0|3
SYP2192|Kültür Yönetimi ve Etkenleri 2|3|0|0|3
SYP3241|Halkla İlişkiler (STF)|3|0|0|3
MIM1422|Sanat ve Mimarlık Tarihine Giriş|3|0|0|3
MIM2421|Mimarlık Tarihi|3|0|0|3
MIM1412|Uygarlık tarihi|3|0|0|3
HRT2941|Haritacılık Bilim Tarihi|3|0|0|3
ITB2020|Bilim Tarihi|3|0|0|3
INS2462|Trafik Güvenliği|3|0|0|3
MDB4011|Almanca Dil Becerilerine Giriş|3|0|0|3
MDB4021|Almanca Dil Becerileri|3|0|0|3
MAK2100|Makine Teknolojisi Tarihi|3|0|0|3
ITB3250|Psikolojiye Giriş|3|0|0|3
ITB3360|Sanat Tarihi|3|0|0|3
MTP4760|16.yüzyıldan Günümüze İstanbulda Dans|3|0|0|3
GIM4101|Mühendislikte İnovasyon ve Girişimcilik|3|0|0|3
TDB4011|Etkili İletişim Ve Hazırlıksız Sunum Becerileri|3|0|0|3
TDB4031|Güzel Konuşma ve Diksiyon|3|0|0|3
TDB4041|Türk Öykü ve Romanı|3|0|0|3
ITB1680|Çok Sesli Müziğe Giriş|3|0|0|3
TDB4051|Akademik Türkçe|3|0|0|3
DNS1220|Beden Farkındalığı ve Nefes Teknikleri|3|0|0|3
DNS1240|Yoga ve Anatomi|3|0|0|3
GIM4151|İnovasyon ve Girişimcilik|3|0|0|3
ITB4040|Gönüllülük Çalışmaları|3|0|0|3
TDB4061|Yeditepe İstanbul|3|0|0|3
ISL1150|Kariyer Planlama|3|0|0|3
KIM1052|Hayatın İçinde Kimya|3|0|0|3
CEV3333|Patent ve Ticarileşme|3|0|0|3
BED1013|Pilates Temel Eğitimi|3|0|0|3
MDB1016|Temel Arapça 2|3|0|0|3
MDB1004|Temel İspanyolca 2|3|0|0|3
MKT2201|Kişisel Farkındalık ve Gelişim|3|0|0|3
GRA2024|Sanal Evrene Giriş (Metaverse)|3|0|0|3
EUT2022|NFT'ye Giriş|3|0|0|3
MDB1001|Temel Fransızca 1|3|0|0|3
MDB1003|Temel İspanyolca 1|3|0|0|3
MDB1007|Temel İtalyanca 1|3|0|0|3
MDB1009|Temel Yunanca 1|3|0|0|3
MDB1011|Temel Çince 1|3|0|0|3
MDB1013|Temel Japonca 1|3|0|0|3
SBO1180|Türk Kültür Tarihi|3|0|0|3
MDB1015|Temel Arapça 1|3|0|0|3
MDB1017|Temel Farsça 1|3|0|0|3
OKL2350|Beslenme ve Sağlık|3|0|0|3
MDB1019|Temel Rusça 1|3|0|0|3
RPD2000|Bağımlılık ve Bağımlılıkla Mücadele|3|0|0|3
SBP2020|Deprem ve Planlama|3|0|0|3
SBO1120|Türk Kültür Coğrafyası|3|0|0|3
INS4910|Afet Bilgisi ve Farkındalığı|3|0|0|3
TRO2730|Medya Okuryazarlığı|3|0|0|3
MDB1010|Temel Yunanca 2|3|0|0|3
CEV3334|Çevre ve İnsan|3|0|0|3
BTO1910|Eğitim Teknolojilerinde Güncel Uygulamalar|3|0|0|3
MAT4279|Yükseköğretimde Temel Hak Ve Sorumluluklar|3|0|0|3
FBO2260|Sürdürülebilirlik ve Eğitim|3|0|0|3
MDB1002|Temel Fransızca 2|3|0|0|3
IMO2150|Lineer Cebirde Kavramlar ve İspatlar|3|0|0|3
ING2350|İngilizce Akademik Yazma ve Sunum Becerileri|3|0|0|3
MDB1008|Temel İtalyanca 2|3|0|0|3
SNF2210|Gençlik ve Eğitim|3|0|0|3
SBO1190|Masal ve Hikaye Anlatıcılığı|3|0|0|3
SBO1230|Çocuklarla Felsefe|3|0|0|3
SBO1240|Çevresel Vatandaşlık ve Eğitim|3|0|0|3
BLM4595|İnsan Merkezli Yapay Zeka|3|0|0|3
TRO2281|Türk Dili Tarihi|3|0|0|3
EGT1022|Sosyal Antropoloji|3|0|0|3
EGT4041|Eğitim Yönetimi|3|0|0|3
EGT2031|İnsan Kaynakları Yönetimi|3|0|0|3
MTM3611|Matematik Tarihi|3|0|0|3""",
}

DAYS = ["MON", "TUE", "WED", "THU", "FRI"]
FIRST_HOUR, LAST_HOUR = 9, 17  # classes run 09:00–17:50 in 50-minute periods


def rows(block: str):
    for line in block.strip().splitlines():
        code, name, t, u, lab, credit = line.split("|")
        yield code, name, int(t), int(u), int(lab), int(credit)


def blocks(t: int, u: int, lab: int) -> list[int]:
    """Weekly hours as blocks: theory in one block, practice + lab in a second one."""
    return [n for n in (t, u + lab) if n]


def meeting(day: str, hour: int, length: int) -> dict:
    return {"day": day, "start": f"{hour:02d}:00", "end": f"{hour + length - 1:02d}:50"}


def place(grid: set, length: int, start_day: int) -> dict:
    """First free (day, hour) block in this grid, trying days in a rotating order."""
    for d in range(5):
        day = DAYS[(start_day + d) % 5]
        for hour in range(FIRST_HOUR, LAST_HOUR - length + 2):
            cells = {(day, h) for h in range(hour, hour + length)}
            if not cells & grid:
                grid |= cells
                return meeting(day, hour, length)
    raise RuntimeError("timetable full")


def build() -> dict:
    rng = random.Random(2027)  # noqa: S311 – made-up timetable, not security; fixed seed = same file every time
    courses, seen = [], set()

    for year, block in COMPULSORY.items():
        # one grid per year and section, so a year's compulsory courses never clash with each other
        grids = [set(), set()]
        for i, (code, name, t, u, lab, credit) in enumerate(rows(block)):
            sections = []
            for s, grid in enumerate(grids[: 2 if year <= 2 else 1]):
                meetings = [] if code in NO_CLASS_TIME else [place(grid, n, i * 2 + s) for n in blocks(t, u, lab)]
                sections.append({"section": f"0{s + 1}", "seats": 90 - 10 * year, "meetings": meetings})
            courses.append(
                {
                    "code": code,
                    "title": name,
                    "credits": credit,
                    "category": "core",
                    "prerequisites": PREREQUISITES.get(code, []),
                    "sections": sections,
                }
            )
            seen.add(code)

    for pool, block in ELECTIVE_POOLS.items():
        seats = {"Mesleki Seçmeli": 40, "Mesleki Seçmeli 2": 30}.get(pool, 50)
        for code, name, t, u, lab, credit in rows(block):
            if code in seen:  # a course listed in two pools (e.g. ISL3660) is kept once
                continue
            seen.add(code)
            meetings = []
            for n in blocks(t, u, lab):
                day = rng.choice(DAYS)
                hour = rng.randint(FIRST_HOUR, LAST_HOUR - n + 1)
                meetings.append(meeting(day, hour, n))
            courses.append(
                {
                    "code": code,
                    "title": name,
                    "credits": credit,
                    "is_elective": True,
                    "category": pool,
                    "sections": [{"section": "01", "seats": seats, "meetings": meetings}],
                }
            )

    return {
        "catalog": {
            "university": "Yıldız Teknik Üniversitesi",
            "department": "Bilgisayar Mühendisliği",
            "term": "2026-2027 Bahar",
            "source": "Courses, credits and prerequisites: bologna.yildiz.edu.tr, program 550 (read 15 Dec 2026). "
            "Sections, days, times and seats are made up for testing.",
        },
        "program": "Bilgisayar Mühendisliği Lisans Programı (%30 İngilizce)",
        "courses": courses,
    }


if __name__ == "__main__":
    doc = build()
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Wrote {OUT} – {len(doc['courses'])} courses")
