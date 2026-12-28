# 야간 작업실: 봉인 해제 — 3D 방탈출

NVIDIA SimReady 3D 에셋(CC BY 4.0)으로 만든 모바일 친화 실시간 3D 웹 방탈출 게임.
three.js r180 단일 페이지, 빌드 과정 없음, GitHub Pages 정적 호스팅.

**플레이:** https://milkyak90-creator.github.io/simready-escape-3d/

## 조작
- 한 손가락 드래그: 둘러보기 · 두 손가락 핀치/스크롤: 확대·축소
- 오브젝트 탭: 조사 / 열기 / 사용
- 하단 시점 프리셋(전체·책상·게시판·서랍장·사물함·선반·출입문)
- 가방 아이템 선택 → 대상 탭 → 사용
- 💡 3단계 힌트 · 📒 단서 노트 · ℹ️ 크레딧 · ↺ 리셋 · 🔊 사운드

## 퍼즐 흐름 (스포일러)
1. 벽시계(02:15) + 게시판 수칙 1번 → 서랍 3자리 **215** → 서랍 열림 → 사물함 열쇠 + 쪽지
2. 사물함 열쇠 선택 → 왼쪽 벽 사물함(SimReady 조인트 문) 열림 → 배터리 획득
3. 배터리 선택 → 책상 UV 램프 장착 → 자외선 점등 → 게시판 숨은 형광 글씨 **앞 두 자리 7 · 3**
4. 게시판 수칙 2번(멈춘 시계를 거꾸로) → 봉인 케이스 3자리 **512** → 케이스 뚜껑(조인트) 열림 → **뒷 두 자리 9 · 1** + 봉인 코어
5. 출입문 키패드 4자리 **7391** → 봉인 해제 → 문 열림 → 탈출 완료 (시간·힌트·등급)

## 에셋
`assets/glb/*.glb` — NVIDIA SimReady 원본을 `codepawl/simready-glb`가 meshopt + WebP로 압축한 실물 에셋 26종
(`EXT_meshopt_compression`, `EXT_texture_webp`, `KHR_mesh_quantization`, `KHR_physics_rigid_bodies` 조인트 포함).
자세한 출처와 라이선스는 [CREDITS.md](CREDITS.md) 참고.

## 로컬 실행
ES 모듈 + fetch를 사용하므로 정적 서버로 열어야 합니다.

```bash
cd site   # (저장소 루트)
python3 -m http.server 8000
# http://localhost:8000
```
