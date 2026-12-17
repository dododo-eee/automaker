---
name: ClickSeoul Design
description: Cream illustrated paper design for Korean interactive learning materials.
colors:
  ink: '#2d4346'
  paper: '#fffdf6'
  search: '#376962'
  save: '#f4e1a8'
  highlight: '#d9f99d'
typography:
  title:
    fontFamily: 'Apple SD Gothic Neo, Noto Sans KR, Noto Sans CJK KR, Malgun Gothic, system-ui, sans-serif'
    fontSize: 'clamp(30px,3.1vw,43px)'
    fontWeight: 700
    lineHeight: 1.1
  section:
    fontSize: '26px'
    fontWeight: 700
  field:
    fontFamily: 'SF Pro KR, Apple SD Gothic Neo, Noto Sans KR, Noto Sans CJK KR, Malgun Gothic, system-ui, sans-serif'
    fontSize: '15px'
    fontWeight: 600
---
# Overview
Cream illustrated paper, bold Korean sans-serif, hand-drawn inline SVG icons. Preserve content sequence. No tape or adhesive-like header decorations. Core concepts, operating principles and cautions use identical paper background and ink; no category-specific colors or tinted panels. Distinguish sections with typography, numbering and thin rules. Teal for query actions, warm yellow for saving and focused editable labels only.
# Important text
핵심 문구에 연두색 형광펜 효과(#d9f99d)를 적용한다. 글자 높이 전체를 덮는 배경색으로 표시하며 밑줄이나 글자 하단만 칠하는 효과는 금지한다. 글자색은 기존 ink 유지. 중요한 문구에만 선택적으로 사용하고 섹션 전체 배경에는 적용하지 않는다.
```css
mark, .highlight { background: #d9f99d; color: #2d4346; padding: .08em .16em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
```
# Layout and depth
Maximum sheet width 1170px; faint surrounding grid, subtle paper grain and two shallow offset edges. Responsive grids stack at 680px. Slightly irregular corners and thin dark outlines.
# Components
Toolbar supports editing and saving offline HTML. Edit mode uses dashed outlines and pale yellow focus. Controls have 3px teal focus outlines. Print only the paper content. Prefer native accessible controls and inline SVG diagrams. No external runtime dependencies for saved HTML.
