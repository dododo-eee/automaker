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

첫 게시 전에 `aistudy.html`의 (예시) 카드 2개와 `aistudy/sample_01.html`을 지운다.

## 도구 (`tools/`)

| 파일 | 내용 |
| --- | --- |
| `tutorial_builder.html` | 튜토리얼 생성기. PC에서 브라우저로 열어 쓴다. 인터넷 연결 없이 동작한다 |
| `tutorial_template.html` | 튜토리얼 기준 템플릿 |
| `build_builder.py` | 템플릿을 고친 뒤 실행하면 생성기와 예시 튜토리얼을 다시 만든다: `python3 tools/build_builder.py` |
| `튜토리얼_작업계획표.html` | 작업 계획표 (단계별 기록, MD 저장) |

## 개인정보

성명, 주민등록번호, 전화번호, 계좌번호 등이 보이는 화면은 오프라인 마스킹 도구로 가린 뒤에만 튜토리얼에 넣는다. 저장소에 한 번 올라간 내용은 파일을 지워도 커밋 기록에 남는다.
