# blockAI Lite

[English](README.md) · [Bahasa Indonesia](README.id.md) · **한국어** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [Español](README.es.md)

광고와 추적기를 차단하고, 팝업을 제한하며, 위험한 링크나 사이트를 열기 전에 경고해 주는 Chrome 확장 프로그램(Manifest V3)입니다. 모든 검사는 사용자의 컴퓨터에서 실행되며 원격 측정(telemetry)은 없습니다.

현재 버전은 0.16.2입니다. 홈 패널과 검사 페이지는 16개 언어로 제공됩니다. 자세히 보기 화면과 설정 페이지는 아직 인도네시아어로만 제공됩니다.

Android 버전: [blockAI for Android](https://github.com/Artaniel901/blockAI-android).

## 스크린샷

| 홈 패널 | 링크 검사 |
|---|---|
| <img src="docs/screenshots/popup-home.png" width="300" alt="YouTube, 인터넷 보기, 파일·링크 검사 버튼이 있는 blockAI 홈 패널"> | <img src="docs/screenshots/check-link.png" width="480" alt="evil.example에 대해 위험 결과를 보여 주는 링크 검사 페이지"> |

| 위험한 페이지 앞의 경고 | 차단된 페이지 |
|---|---|
| <img src="docs/screenshots/link-guard-warning.png" width="420" alt="은행 로그인 페이지를 흉내 내는 페이지 위에 표시된 Link Guard 경고"> | <img src="docs/screenshots/blocked-page.png" width="420" alt="주소가 위협 목록에 있어서 차단된 페이지"> |

설정, 보호 요약:

<img src="docs/screenshots/settings.png" width="860" alt="보호 요약과 최근 이벤트가 있는 설정 페이지">

스크린샷은 로컬 테스트 서버에서 테스트용 Chrome 프로필로 찍은 것입니다. 화면 속 사이트 이름(evil.example, bca-login-verify.example)은 지어낸 것입니다.

## 기능

### 광고, 추적기, 페이지 요소
- Chrome의 네트워크 규칙(declarativeNetRequest)으로 광고와 추적기 요청을 차단합니다. 목록은 EasyList, EasyPrivacy, ABPindo(인도네시아), List-KR, YousList(한국)로 만들었습니다.
- 광고 요소를 숨기며, 2,619개 사이트에는 사이트별 규칙이 있습니다. 쿠키 배너도 켜면 숨길 수 있습니다.
- 요소 선택기: 숨기고 싶은 페이지 부분을 클릭하면 그 사이트의 규칙으로 저장됩니다.
- 일반 사이트의 광고 차단 감지 스크립트를 처리하고, 단축 링크 페이지에서는 카운트다운을 빠르게 하지 않으면서 도움을 줍니다.

### 팝업
- 균형(Balanced)과 엄격(Strict) 두 가지 모드가 있습니다. 균형 모드는 클릭으로 직접 여는 창을 계속 허용합니다. 엄격 모드는 로그인 창을 포함한 모든 새 창을 제한합니다.

### 위험한 링크와 사이트
- Link Guard는 의심스러운 주소 패턴을 확인합니다. 인도네시아와 한국 브랜드(BCA, BRI, DANA, Tokopedia, Naver, Toss 등)를 흉내 내는 도메인, 라틴 문자처럼 보이는 키릴 문자나 그리스 문자, 무료 업로드 호스트의 프로그램 파일이 대상입니다.
- 로컬 ML 모델(PhiUSIIL 데이터셋으로 학습한 로지스틱 회귀)이 도메인 이름의 점수를 매깁니다. "Situs ini aman"(이 사이트는 안전합니다)이나 "Laporkan phishing"(피싱 신고) 같은 사용자의 선택에서 학습합니다.
- 공개된 피싱 및 악성코드 도메인 목록은 12시간마다 자동으로 갱신됩니다. 이 목록에 있는 페이지는 열리기 전에 차단됩니다.

### 홈과 검사
- 홈 패널에는 큰 버튼이 세 개 있습니다. YouTube, 인터넷 보기, 파일·링크 검사입니다.
- 파일·링크 검사: 링크를 붙여 넣으면 안전, 자세히 살펴보세요, 위험 중 하나로 결과가 이유와 함께 표시됩니다. 링크는 열리지 않으며 어디로도 전송되지 않습니다.
- 모든 다운로드는 파일 이름, 파일 형식, Chrome 자체의 판정, 출처 사이트를 기준으로 검사합니다. blockAI는 다운로드한 파일을 열거나 실행하지 않습니다.

### 사이트별 설정
- 사이트 프로필: 광고, 추적기, 요소, 팝업, 쿠키 배너, Link Guard, ML을 각 사이트와 그 하위 도메인별로 따로 설정할 수 있습니다.
- 한 사이트만 일시 중지하거나 모든 사이트를 일시 중지할 수 있습니다.
- 은행, 전자지갑, 결제 게이트웨이, 정부 사이트는 광고 목록으로 필터링하지 않으므로 계속 정상 작동합니다.

### 사용자 데이터
- 로컬에 저장되는 일별 및 7일 기록: 숨긴 요소, 막은 팝업, 경고, 차단된 페이지. 기록되는 것은 도메인 이름뿐입니다. 기록은 30일 동안 보관되며, 기록을 끌 수 있고 기록을 삭제할 수도 있습니다.
- 설정의 Data & cadangan(데이터 및 백업)에서 전체 백업과 복원을 할 수 있습니다. 복원은 되돌릴 수 있습니다.

### blockAI Companion (선택 사항)
blockAI Companion Windows 앱이 설치되어 있으면 홈 패널에 컴퓨터의 보안 점수와 프로그램 검사 결과가 표시됩니다. 다운로드가 끝난 파일도 Companion이 검사할 수 있습니다. 둘은 Native Messaging으로, 그 컴퓨터 안에서만 통신합니다. Companion은 이 저장소에 없으며, 확장 프로그램은 Companion 없이도 완전히 작동합니다.

## YouTube

YouTube는 자체 광고를 검사합니다. 광고나 광고 측정이 차단되거나, 동영상 데이터에서 제거되거나, 숨겨지거나, 자동으로 건너뛰어지면 무료 YouTube 계정에는 광고 차단기를 쓸 수 없다는 경고가 나올 수 있고 동영상이 멈출 수도 있습니다.

그래서 blockAI는 기본적으로 YouTube에서 광고와 추적기를 필터링하지 않습니다(youtube.com, youtube-nocookie.com, youtubekids.com, 다른 사이트에 삽입된 YouTube 동영상, YouTube 안의 프레임). 전역 설정과 자동 모드도 이 동작을 바꾸지 않습니다. 링크 검사, 위험 사이트 차단, 팝업 제어, 쿠키 배너, 직접 만든 요소 규칙은 YouTube에서도 계속 작동합니다.

YouTube 광고를 차단하려면 youtube.com을 열고 blockAI 아이콘을 클릭한 다음 Atur situs ini(이 사이트 설정)를 열어 Iklan(광고)을 켭니다. 원하면 Tracker도 켜고 Simpan(저장)을 누른 뒤 페이지를 새로 고칩니다. 그러면 YouTube가 광고 차단기 경고를 표시할 수 있습니다. blockAI는 이 경고를 절대 숨기지 않으므로 실제로 어떤 일이 일어나는지 항상 볼 수 있습니다. 기본값으로 되돌리려면 두 스위치를 다시 끄고 저장하세요.

## 개인정보 보호

- 원격 측정도 계정도 없습니다. 설정, 기록, ML 학습 데이터는 컴퓨터의 Chrome 저장소에 보관됩니다.
- 확장 프로그램은 12시간마다 `malware-filter.gitlab.io`에서 위협 목록 두 개만 내려받습니다. 사용자의 탐색 기록은 전송되지 않습니다. 이 다운로드는 설정의 "Daftar ancaman otomatis"(자동 위협 목록)에서 끌 수 있습니다.
- 확장 프로그램은 HTTPS 연결을 읽거나 변경하지 않으며 인증서를 설치하지 않습니다.

## 설치

blockAI Lite는 아직 Chrome 웹 스토어에 없습니다. 설치 방법은 다음과 같습니다.

1. 이 저장소를 다운로드하고(Code 버튼, 그다음 Download ZIP) 압축을 풉니다. 폴더는 삭제되지 않을 곳에 두세요.
2. Chrome에서 `chrome://extensions`를 엽니다.
3. 오른쪽 위의 개발자 모드를 켭니다.
4. 압축해제된 확장 프로그램을 로드합니다(Load unpacked)를 클릭하고 `manifest.json`이 들어 있는 폴더를 선택합니다.
5. 도구 모음의 퍼즐 아이콘에서 blockAI 아이콘을 고정합니다.

Chrome은 그 폴더에서 바로 확장 프로그램을 실행하므로 폴더를 옮기거나 이름을 바꾸지 마세요. 확장 프로그램 ID는 폴더 경로로 계산됩니다. 다른 폴더를 쓰면 새 확장 프로그램이 되고, 이전 설정과 ML 학습 데이터는 따라 옮겨지지 않습니다.

업데이트하려면 폴더의 내용을 새 버전으로 바꾼 다음 `chrome://extensions`에서 blockAI Lite의 새로고침(Reload)을 클릭합니다. 버전별 변경 사항은 [INSTALL.md](INSTALL.md)(인도네시아어)에 정리되어 있습니다.

최소 Chrome 버전은 121입니다. 다른 Chromium 기반 브라우저는 테스트하지 않았습니다.

## 권한

| 권한 | 사용 목적 |
|---|---|
| `storage` | 설정, 사이트 프로필, 로컬 기록, ML 학습 데이터 |
| `alarms` | 12시간마다 위협 목록 갱신 |
| `declarativeNetRequest` | 광고, 추적기, 위험 사이트 요청 차단 |
| `activeTab`, `tabs` | 패널과 사이트 프로필을 위해 현재 탭에 어떤 사이트가 열려 있는지 확인 |
| `nativeMessaging` | 설치되어 있다면 blockAI Companion과 통신 |
| `downloads` | 위험한 파일을 검사하기 위해 다운로드 목록 읽기 |
| `scripting` | 광고를 켠 YouTube 도메인에서만 YouTube 스크립트 추가 |
| `http://*/*`, `https://*/*` | 모든 사이트에서 필터와 Link Guard 실행 |

## 폴더 구조

| 경로 | 내용 |
|---|---|
| `manifest.json` | 확장 프로그램 선언과 버전 번호 |
| `background.js` | 서비스 워커: 설정, 네트워크 규칙, 위협 목록, 다운로드 |
| `core.js` | 공용 정책 로직: 사이트 프로필, YouTube 규칙, 동적 규칙 |
| `content.js`, `anti-adblock.js`, `popup-guard.js`, `site-ads.js`, `player-ads.js` | 페이지 안에서 실행되는 스크립트 |
| `youtube-network.js` | YouTube 광고 데이터를 제거하며, 켰을 때만 추가됨 |
| `phishing-ml.js`, `phishing-ml-page.js` | 로컬 ML 모델 |
| `pages/` | 패널, 설정, 차단 페이지, 검사 페이지 |
| `rules/`, `data/` | 변환된 필터 목록, 초기 데이터, 번역 |
| `ml/` | 데이터셋과 모델 학습 스크립트 |
| `docs/screenshots/` | 이 README의 이미지 |
| `tools/` | 빌드 및 검사 도구 |
| `tests/` | 자동화된 테스트 |

## 개발

npm 의존성은 없습니다. Node.js 22 이상만 있으면 됩니다(Node.js 24에서 테스트함).

저장소 폴더에서 모든 테스트를 실행합니다.

```bash
node --test "tests/*.test.js"
```

필터 목록을 다시 빌드합니다. 최신 목록을 사용자가 고른 캐시 폴더로 내려받습니다.

```bash
node tools/build-filters.cjs <cache-folder> --download
```

기타 도구:
- `node tools/contrast.cjs`는 인터페이스 텍스트 색상의 대비를 확인합니다.
- `node tools/ui-shots.cjs <extension-folder> <output-folder>`는 헤드리스 테스트 Chrome에서 확장 프로그램 페이지를 렌더링하고 스크린샷을 저장합니다. 모든 호스트 이름은 로컬 테스트 서버로 연결됩니다.
- `tools/build-i18n.cjs`는 `tools/i18n-own.cjs`와 blockAI Android 앱의 텍스트로 `data/i18n.js`를 만듭니다. 해당 Android 프로젝트의 `res` 폴더가 필요합니다.
- `ml/`에는 데이터셋 빌더와 모델 학습이 들어 있습니다. [ml/README.md](ml/README.md)를 참고하세요.

## 한계

- 함께 제공되는 광고 목록은 확장 프로그램을 다시 빌드할 때만 바뀝니다. 위협 목록은 스스로 갱신되지만 광고 목록은 그렇지 않습니다.
- 확장 프로그램은 Chrome에서만 작동합니다. 다른 앱 안의 광고는 손이 닿지 않습니다.
- "안전"은 검사에서 아무것도 찾지 못했다는 뜻입니다. 사이트나 파일이 안전하다는 보장이 아닙니다.
- 자동화된 테스트는 테스트 페이지와 모의 API를 사용합니다. 로그인한 무료 계정에서의 YouTube 동작은 실제로 테스트하지 않았습니다.

## 라이선스

blockAI 코드는 MIT 라이선스를 따르며, [LICENSE](LICENSE)를 참고하세요.

함께 제공되는 필터 데이터(`rules/ads.json`, `rules/trackers.json`, `data/filters.js`)는 서드파티 목록에서 변환한 것이며 원래의 라이선스를 그대로 유지합니다. EasyList, EasyPrivacy, ABPindo(GPL-3.0 또는 CC BY-SA 3.0), List-KR(GPL-3.0), YousList(CC BY 4.0)입니다. ML 모델은 PhiUSIIL 데이터셋(Prasad and Chandra, 2024, CC BY 4.0)으로 학습했습니다. 자세한 내용은 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)에 있습니다.
