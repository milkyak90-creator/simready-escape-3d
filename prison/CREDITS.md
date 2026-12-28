# 크레딧 · 라이선스

## 3D 모델 — NVIDIA SimReady (CC BY 4.0)

이 게임의 3D 모델은 **NVIDIA SimReady**가 제작한 에셋을 **CC BY 4.0** (Creative Commons Attribution 4.0 International) 라이선스로 사용한 것입니다.

- 원본: [nvidia/simready-assets](https://huggingface.co/datasets/nvidia/simready-assets) — 저작: NVIDIA SimReady
- 웹용 압축본: [codepawl/simready-glb](https://huggingface.co/datasets/codepawl/simready-glb) — glTF 변환, `EXT_meshopt_compression` + `EXT_texture_webp` 압축 (형식 변환만 수행)
- 라이선스 전문: https://creativecommons.org/licenses/by/4.0/
- 변경 사항: 형식 변환된 압축본을 사용했고, 게임 내 배치·스케일·조명·일부 재질(모니터 화면 등)만 변경했습니다. 로딩 시 텍스처를 384px로 줄여 GPU 메모리를 절약했습니다.

### 사용한 에셋 19종 (약 11.7 MB)

`desk_a01` · `chair_office_fabric_manager_a01` · `cabinet_file_c04` · `cabinet_file_d01` · `storage_locker_double_bench_b01` · `storage_shelf_basic_b01` · `computer_monitor_office_a01` · `computer_keyboard_a01` · `lamp_table_bedside_a01` · `measurement_clock_alarm_a01` · `book_open_a01` · `paper_stack_a01` · `misc_notebook_a01` · `dishware_mug_a01` · `fireExtinguisher_abc_a03` · `trashCan_office_gray_a03` · `safety_firstAidKit_box_plastic_a01` · `box_cardboard_open_a01` · `warehouse_fireAlarm_wallSwitch_a01`

## 글꼴

- **나눔명조 (Nanum Myeongjo)** — 네이버, SIL Open Font License 1.1 (`fonts/nm400.woff2`, `fonts/nm700.woff2`)

## 런타임

- [three.js](https://threejs.org/) r180 (MIT License) — `GLTFLoader`, `MeshoptDecoder`, `RoomEnvironment` (`vendor/`에 로컬 포함)

## 직접 제작

- 감방·복도·세탁실·보안실 구조물(창살, 문, 세탁기, 침대, 배전함, CCTV 카메라, 비상구 등)과 모든 조명: 본 프로젝트
- 모든 텍스처(콘크리트·타일·간판·달력·낙서·게시판·배전함·CCTV 화면·증거 사진 8종·소지품 아이콘): Canvas 2D 절차 생성
- 모든 소리(발소리, 철문, 무전기, 키패드, 경보, 환경음, 배경 음악): Web Audio API 실시간 합성 (외부 오디오 파일 없음)
- 이야기·인물(0419, 칠성, 황소, 소장)·대사·퍼즐·UI·코드: 본 프로젝트에서 새로 쓴 것
