# 클릭.서울

행정실 업무 안내 사이트와 자동재생 튜토리얼 제작 도구입니다.

## 사이트 (GitHub Pages로 공개하는 파일)

| 파일 | 내용 |
| --- | --- |
| `index.html` | 홈 (히어로는 별도 디자인을 받아 교체 예정) |
| `program.html` | 자동화 프로그램 |
| `aistudy.html` | AI 스터디 목록. `<!-- AUTO_LIST_START -->` ~ `<!-- AUTO_LIST_END -->` 사이에 카드가 자동으로 들어간다 |
| `salarystudy.html` | 급여 스터디 목록 (같은 구조) |
| `aistudy/`, `salarystudy/` | 각 목록의 튜토리얼 HTML 파일 |
| `DESIGN.md` | 디자인 규칙. 모든 페이지와 튜토리얼이 따른다 |

## 히어로 그림 (`images/`)

`hero_home.jpg`, `hero_program.jpg`, `hero_aistudy.jpg`, `hero_salarystudy.jpg`를 올리면 각 페이지 히어로 배경으로 나온다. 파일이 없으면 레몬 단색으로 나온다.

## 도구 (`tools/`)

| 파일 | 내용 |
| --- | --- |
| `tutorial_builder.html` | 튜토리얼 생성기. 업무 자료를 붙여 넣으면 단계·화면 그림·비고가 자동으로 만들어지고, 입력칸에서 고치면 미리보기에 바로 반영된다. PC 브라우저에서 인터넷 연결 없이 동작하며 자료를 외부로 보내지 않는다 |
| `tutorial_template.html` | 튜토리얼 기준 템플릿 |
| `hero_image.html` | 히어로 그림 만들기. 디자인 규칙을 담은 요청문으로 ChatGPT를 열고, 받은 그림을 사이트 머리에 맞춰 본 뒤 `images/hero_페이지.jpg`로 저장한다 |
| `tools/apps_script/Code.gs` | 구글 시트에서 쓰는 자동 게시 스크립트. 토큰은 코드에 없고 Apps Script의 `GITHUB_TOKEN` 속성에서만 읽는다 |
| `build_builder.py` | 템플릿을 고친 뒤 실행하면 생성기 안의 템플릿을 다시 넣는다: `python3 tools/build_builder.py` |
| `튜토리얼_작업계획표.html` | 작업 계획표 (단계별 기록, MD 저장) |

## 개인정보

성명, 주민등록번호, 전화번호, 계좌번호 등이 보이는 화면은 오프라인 마스킹 도구로 가린 뒤에만 튜토리얼에 넣는다. 저장소에 한 번 올라간 내용은 파일을 지워도 커밋 기록에 남는다.
