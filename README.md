# 💼 Санхүүгийн бүртгэл — Firebase + GitHub Pages

Жижиг, дунд аж ахуйн нэгжийн нягтлан бодох бүртгэлийн веб программ. **Үнэгүй** ажиллана:

| Хэсэг | Үйлчилгээ | Үнэ |
|---|---|---|
| Вэбсайт | GitHub Pages | Үнэгүй (public repo) |
| Нэвтрэлт | Firebase Authentication (Google, имэйл) | Үнэгүй |
| Өгөгдөл | Cloud Firestore | Үнэгүй Spark багц: 1 GiB, өдөрт 50,000 уншилт / 20,000 бичилт |

Журнал, гүйлгээ баланс, ерөнхий дэвтэр, СБТ/ОДТ/МГТ/ӨӨТ (361-р тушаал), ААНОАТ, НӨАТ/ХХОАТ/НДШ, харилцагч, тооцоо нийлэх акт, **банкны хуулга / кассын импорт**, он хаах, Excel татах, хэвлэх, олон хэрэглэгч, олон байгууллага.

---

## Суулгах (≈15 минут, нэг удаа)

### 1. Firebase төсөл үүсгэх
1. <https://console.firebase.google.com> → **Create a project** → нэр: `sankhuu` (Google Analytics хэрэггүй).
2. **Build → Authentication → Get started** → **Sign-in method**:
   - **Google** → Enable → Save
   - **Email/Password** → Enable → Save
3. **Build → Firestore Database → Create database** → байршил: `asia-east2 (Hong Kong)` эсвэл ойрын → **Start in production mode** → Create.
4. Firestore → **Rules** таб → энэ repo-ийн `firestore.rules` файлын агуулгыг бүтнээр нь буулгаад **Publish**.
5. ⚙ **Project settings → General → Your apps → `</>` (Web)** → апп нэр `sankhuu` → Register → гарсан `firebaseConfig`-ийг хуулна.

### 2. GitHub-д байршуулах
1. GitHub дээр **public** repo үүсгэнэ (жишээ нь `sankhuu`).
2. Энэ хавтсын бүх файлыг (бүх файл) repo-д оруулна — **Add file → Upload files** дээр чирж тавиад Commit.
3. `config.js` файлыг GitHub дээр ✏ засаж, `window.FIREBASE_CONFIG = null;`-ийг өөрийн тохиргоогоор солино:
   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "sankhuu-xxxxx.firebaseapp.com",
     projectId: "sankhuu-xxxxx",
     storageBucket: "sankhuu-xxxxx.appspot.com",
     messagingSenderId: "...",
     appId: "1:...:web:..."
   };
   ```
   > Энэ утгууд нууц биш (вэб апп бүрт ил байдаг). Өгөгдлийн хамгаалалт `firestore.rules`-ээр хийгдэнэ.
   > `config.js`-ийг засахгүй бол сайт анх нээхэд config-оо буулгах дэлгэц гарна (зөвхөн тэр хөтөчид хадгална).
4. Repo → **Settings → Pages** → Source: **Deploy from a branch** → Branch: `main` / `(root)` → Save. 1–2 минутын дараа сайт `https://<таны-нэр>.github.io/sankhuu/` хаягаар нээгдэнэ.

### 3. Домэйнийг Firebase-д зөвшөөрөх
Firebase Console → **Authentication → Settings → Authorized domains → Add domain** → `<таны-нэр>.github.io`

### 4. Ашиглах
1. Сайтаа нээгээд **Google-ээр нэвтрэх** (эсвэл имэйлээр бүртгүүлэх).
2. **Байгууллага үүсгэх** → нэр оруулна → «Шинээр эхлэх» эсвэл «Демо өгөгдөл».
3. Хамтран ажиллагч: **Тохиргоо → Өгөгдөл, нөөц → Урих** → имэйлийг нь оруулна. Тэр хүн сайт руу орж тэр имэйлээрээ нэвтрэхэд **«Нэгдэх»** товч гарна.

---

## Аюулгүй байдал
- Байгууллагын өгөгдлийг **зөвхөн гишүүд** уншиж, бичнэ (`firestore.rules`).
- Урилгаар нэгдэхэд имэйл баталгаажсан байх шаардлагатай (Google данс автоматаар баталгаажсан).
- Гишүүн нэмэх, хасах, байгууллагын нэр солихыг зөвхөн **эзэмшигч** хийнэ.
- Бүх өөрчлөлт **Тохиргоо → Өөрчлөлтийн түүх**-д хэн, хэзээ гэдэгтэй хадгалагдана.
- Тогтмол **Тохиргоо → Өгөгдөл → ⬇ Нөөц (JSON) татах** хийж байгаарай.

## Үнэгүй хязгаарын талаар
Firestore-ийн Spark багц өдөрт 50,000 уншилт өгдөг. Сайтыг нээх бүрт журналын баримтын тоогоор уншилт хийгдэнэ (жишээ нь 1,000 баримт → ~1,000 уншилт). Жижиг, дунд байгууллагад хангалттай. Хязгаар дуусвал программ «үнэгүй хязгаар дууссан» гэж мэдэгдэж, маргааш нь сэргэнэ.

## Firebase Hosting (сонголтоор, GitHub Pages-ийн оронд)
```bash
npm i -g firebase-tools
firebase login
firebase use --add        # төслөө сонгоно
firebase deploy           # hosting + firestore.rules
```
Сайт `https://<project-id>.web.app` хаягаар гарна (домэйн автоматаар зөвшөөрөгдсөн).

## Шинэчлэх
Шинэ хувилбарын `index.html` (ба шаардлагатай бол `vendor/`)-ийг repo-д дахин upload хийнэ. `config.js`-ийг дарж бичихгүй байхыг анхаар. Өгөгдөл Firestore-д байгаа тул хэвээр үлдэнэ.

## Файлууд
| Файл | Юу |
|---|---|
| `index.html` | Нүүр хуудас (Firebase SDK, Excel санг албан ёсны CDN-ээс ачаална) |
| `config.js` | Таны Firebase тохиргоо |
| `firestore.rules` | Өгөгдлийн аюулгүйн дүрэм — Firebase Console-д буулгана |
| `firebase.json` | Firebase CLI-ээр байршуулах бол |
| `js/`, `styles.css` | Программын код (engine, api, интерфейс, 92 данс, 131 загвар) |
