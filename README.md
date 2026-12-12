# 🍎 교직원 중고장터

선생님들끼리 물건을 사고파는 학교 중고거래 사이트입니다. **Firebase 무료 요금제(Spark)** 만으로 돌아가며, 카드 등록이 필요 없습니다.

- **판매자**: 사진(최대 5장)·가격·설명을 올리고, 관리 비밀번호(숫자 4~6자리)를 정합니다.
- **구매자**: 마음에 드는 물건에 **찜 + 이름 + 희망 가격 + 메시지**를 남깁니다.
- **가격 조율**: 판매자는 각 제안에 **수락 / 역제안(가격 제시) / 거절**로 답합니다.
  역제안을 받은 구매자는 버튼 하나로 그 가격에 다시 제안할 수 있고, 수락하면 물건이 자동으로 `예약중`이 됩니다.
- 판매자는 상태(판매중·예약중·판매완료) 변경, 가격 수정, 삭제도 할 수 있습니다.
  물건을 올린 브라우저는 판매자로 기억되고, 다른 기기에서는 관리 비밀번호를 넣으면 됩니다.

```
public/index.html    화면 틀
public/style.css     디자인
public/app.js        기능 전체
public/config.js     ← 학교 이름, Firebase 설정값 (여기만 수정)
firestore.rules      ← DB 보안 규칙
firebase.json        Firebase Hosting 설정
.firebaserc          ← Firebase 프로젝트 ID
```

> `config.js`의 `apiKey`가 비어 있으면 **데모 모드**로 동작합니다. 데이터가 내 브라우저에만 저장되므로 화면 미리보기용입니다.

### 사진은 어디에 저장되나요?
Firebase의 사진 저장소(Cloud Storage)는 이제 유료 Blaze 요금제에서만 쓸 수 있습니다.
그래서 이 사이트는 사진을 자동으로 작게 줄여서(최대 1280px) **Firestore DB 안에 함께 저장**합니다.
무료 한도(DB 1GB)로 사진 수천 장까지 충분합니다.

---

## 1. Firebase 프로젝트 만들기 (약 5분)

1. https://console.firebase.google.com → **프로젝트 추가** → 이름 입력 (예: `school-market`)
   - Google 애널리틱스는 꺼도 됩니다.
2. **Firestore Database 만들기**
   - 왼쪽 메뉴 **빌드 → Firestore Database → 데이터베이스 만들기**
   - 위치: **asia-northeast3 (서울)** → **프로덕션 모드**로 시작
3. **익명 로그인 켜기** (회원가입 없이 판매자를 구분하는 데 필요)
   - **빌드 → Authentication → 시작하기 → 로그인 방법 → 익명 → 사용 설정 → 저장**
4. **보안 규칙 넣기**
   - **Firestore Database → 규칙** 탭 → 내용을 모두 지우고 `firestore.rules` 파일 내용을 붙여넣기 → **게시**
5. **웹 앱 등록하고 설정값 복사**
   - **프로젝트 개요 옆 ⚙️ → 프로젝트 설정 → 일반 → 내 앱 → `</>`(웹)** → 앱 닉네임 입력 → 앱 등록
   - 화면에 나오는 `firebaseConfig = { ... }` 값을 `public/config.js`의 `FIREBASE` 안에 붙여넣기:
     ```js
     SCHOOL_NAME: '한빛중학교',
     FIREBASE: {
       apiKey: 'AIza...',
       authDomain: 'school-market-xxxx.firebaseapp.com',
       projectId: 'school-market-xxxx',
       storageBucket: 'school-market-xxxx.firebasestorage.app',
       messagingSenderId: '1234567890',
       appId: '1:1234567890:web:abcdef',
     },
     ```
   - 이 값들은 원래 공개용이라 GitHub에 올려도 괜찮습니다. 데이터 보호는 4번의 보안 규칙이 맡습니다.
6. `.firebaserc`의 `YOUR-FIREBASE-PROJECT-ID`를 내 프로젝트 ID(예: `school-market-xxxx`)로 바꾸기

## 2. 배포하기 (Firebase Hosting)

컴퓨터에 [Node.js](https://nodejs.org)(LTS)를 설치한 뒤, 이 폴더에서:

```bash
npm install -g firebase-tools
firebase login
firebase deploy
```

끝나면 `https://school-market-xxxx.web.app` 주소가 나옵니다. 선생님들께 공유하세요!
(`firebase deploy`는 사이트와 보안 규칙을 함께 올립니다.)

**GitHub에 올릴 때마다 자동 배포**하려면 한 번만 실행:
```bash
firebase init hosting:github
```
GitHub 저장소 이름을 묻는 질문에 답하면 GitHub Actions 설정이 만들어집니다.

> Vercel로 배포해도 됩니다. `vercel.json`에 설정이 들어 있어서 Import 후 Deploy만 누르면 됩니다.
> 이 경우에도 보안 규칙은 1-4단계처럼 Firebase 콘솔에 붙여넣어야 합니다.

---

## 알아두면 좋은 점

- **비밀번호 분실**: 판매자가 비밀번호를 잊으면 Firebase 콘솔 **Firestore Database → 데이터 → items**에서 관리자가 해당 문서의 `status`를 바꾸거나 문서를 삭제하면 됩니다.
- **공용 PC**: 판매자로 확인된 브라우저는 계속 기억됩니다. 교무실 공용 PC에서는 다 쓴 뒤 **🔒 잠그기**를 눌러 주세요.
- **누구나 접속 가능**: 로그인이 없어서 주소를 아는 사람은 누구나 보고 글을 쓸 수 있습니다. 주소는 학교 메신저 등 내부에서만 공유하세요.
- **구매자 확인**: 구매자는 이름만 적기 때문에 다른 사람이 같은 이름을 쓸 수도 있습니다. 실제 거래는 얼굴 보고 하시길 권합니다.
- **무료 한도**: DB 1GB, 하루 읽기 5만 회·쓰기 2만 회. 학교 한 곳에서 쓰기에는 넉넉합니다.
- **사진 형식**: 아이폰 HEIC 사진은 일부 브라우저(크롬 등)에서 읽지 못할 수 있습니다. 그럴 땐 JPG로 올려 주세요.
- 분류 목록·사진 최대 장수는 `config.js`의 `CATEGORIES`, `MAX_PHOTOS`에서 바꿀 수 있습니다. (사진을 5장보다 많이 받으려면 `firestore.rules`의 `photoCount <= 5`도 함께 바꿔 주세요.)
