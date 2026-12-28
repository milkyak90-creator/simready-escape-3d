# 크레딧 · 라이선스

## 3D 모델 — NVIDIA SimReady (CC BY 4.0)

이 게임의 3D 모델은 **NVIDIA SimReady**가 제작한 에셋을 **CC BY 4.0** (Creative Commons Attribution 4.0 International) 라이선스로 사용한 것입니다.

- 원본: [nvidia/simready-assets](https://huggingface.co/datasets/nvidia/simready-assets) — 저작: NVIDIA SimReady
- 웹용 압축본: [codepawl/simready-glb](https://huggingface.co/datasets/codepawl/simready-glb) — glTF 변환, `EXT_meshopt_compression` + `EXT_texture_webp` 압축 (형식 변환만 수행)
- 라이선스 전문: https://creativecommons.org/licenses/by/4.0/
- 변경 사항: 원본 에셋을 형식 변환한 압축본을 그대로 사용했으며, 게임 내 배치·스케일·조명·일부 재질(모니터 화면, 램프 발광)만 변경했습니다.

### 사용한 에셋 26종

| 에셋 | 물리 조인트 | 크기 |
|---|---|---|
| desk_a01 | — | 1.68 MB |
| chair_office_fabric_manager_a01 | 12 | 1.72 MB |
| cabinet_file_c04 | 6 (프리즈매틱 서랍) | 0.44 MB |
| cabinet_file_d01 | 6 (프리즈매틱 서랍) | 0.45 MB |
| storage_locker_double_bench_b01 | 8 (리볼루트 문 4 + 잠금 4) | 0.44 MB |
| storage_shelf_basic_b01 | — | 1.89 MB |
| furniture_workbench_modular_a01 | 2 | 0.72 MB |
| computer_monitor_office_a01 | — | 0.22 MB |
| computer_keyboard_a01 | — | 0.22 MB |
| computer_mouse_office_b01 | 5 | 0.42 MB |
| lamp_table_bedside_a01 | 1 | 0.36 MB |
| lamp_uvc_a01 | 1 | 0.42 MB |
| lamp_ceiling_1m_rectangle_a01 | — | 0.24 MB |
| measurement_clock_alarm_a01 | 1 | 0.69 MB |
| case_a01 | 6 (리볼루트 뚜껑·손잡이) | 0.51 MB |
| book_open_a01 | — | 0.82 MB |
| paper_stack_a01 | — | 0.19 MB |
| misc_notebook_a01 | — | 0.24 MB |
| dishware_mug_a01 | — | 0.13 MB |
| fireExtinguisher_abc_a03 | — | 0.85 MB |
| trashCan_office_gray_a03 | — | 0.11 MB |
| electricalSystem_battery_a01 | 1 | 0.61 MB |
| safety_firstAidKit_box_plastic_a01 | 1 | 0.26 MB |
| blinds_window_2m_open_a01 | — | 1.93 MB |
| box_cardboard_open_a01 | — | 0.53 MB |
| warehouse_fireAlarm_wallSwitch_a01 | 1 | 0.49 MB |

합계 약 16.6 MB.

## 런타임 · 제작

- [three.js](https://threejs.org/) r180 (MIT) — `GLTFLoader`, `MeshoptDecoder`, `OrbitControls`, `RoomEnvironment`
- 방 구조·바닥/벽/천장 텍스처, 게시판·벽시계·모니터·책·쪽지·봉인 문양·키패드·창밖 야경 등 모든 텍스처: Canvas 2D 절차 생성
- 사운드: Web Audio API 실시간 합성 (외부 오디오 파일 없음)
- 퍼즐·UI·코드: 본 프로젝트에서 직접 제작
