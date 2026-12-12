// ============================================================
// 사이트 설정 — 이 파일만 고치면 됩니다
// ============================================================
// Firebase 콘솔 → 프로젝트 설정(⚙️) → 일반 → 내 앱 → 웹 앱(</>) → "SDK 설정 및 구성"의
// firebaseConfig 값을 그대로 복사해 FIREBASE 안에 붙여 넣으세요.
// (이 값들은 원래 공개용이라 GitHub에 올려도 괜찮습니다. 보안은 firestore.rules가 맡습니다.)
//
// apiKey가 비어 있으면 "데모 모드"로 동작합니다.
// (데이터가 내 브라우저에만 저장되어 다른 선생님과 공유되지 않음)

export const CONFIG = {
  SCHOOL_NAME: '우리학교',
  FIREBASE: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: '',
  },
  CATEGORIES: ['도서·교재', '전자기기', '가구·생활', '의류·잡화', '육아·아동', '스포츠·취미', '나눔', '기타'],
  MAX_PHOTOS: 5,
};
