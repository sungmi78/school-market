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
    apiKey: 'AIzaSyACg50MwlJisjyO4wDgmQ_v3cupuTHBoZg',
    authDomain: 'agent-36409.firebaseapp.com',
    projectId: 'agent-36409',
    storageBucket: 'agent-36409.firebasestorage.app',
    messagingSenderId: '570585221393',
    appId: '1:570585221393:web:6a547d1e821375f9f4e4b0',
    measurementId: 'G-TFC16M8XM4',
  },
  CATEGORIES: ['도서·교재', '전자기기', '가구·생활', '의류·잡화', '육아·아동', '스포츠·취미', '나눔', '기타'],
  MAX_PHOTOS: 5,
};
