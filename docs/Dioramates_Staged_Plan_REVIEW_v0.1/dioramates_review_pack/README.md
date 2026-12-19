# DIORAMATES — Staged Production Planning Pack

**Version:** 0.1-review (status reconciled 2026-12-16)  
**Status:** APPROVED FOR STAGED EXECUTION — Product Owner explicit authorization dated 2026-12-16 approves E01–E12, including the Experience First amendment and all E09/E11/E12 amendments. This supersedes the earlier review-only / pending-E12 status. Approval of direction is not approval of candidate balance values, unvalidated artwork, real-money commerce, public release or destructive operations.  
**Owner:** ออย / Product Owner  
**Execution record:** `docs/production/` (R00 baseline, backlog, progress, decisions, integration, release readiness, next action).

> Beauty attracts. Experience retains. Attachment makes it unforgettable.

## วิธีใช้ชุดเอกสาร

สถานะเดิม “ตรวจทานก่อนเริ่มงาน” ถูกแทนที่โดยคำสั่งอนุมัติและเริ่มดำเนินการอย่างชัดเจนจาก Product Owner เมื่อ 2026-12-16 แล้ว แผนนี้เป็นเอกสารอ้างอิงที่อนุมัติให้ดำเนินการแบบ staged; Agents แก้ Repository, Game Bible, Save และ Tests ได้ภายในขอบเขตที่อนุมัติ แต่การ Publish สาธารณะ การอนุมัติ Art และ Real-Money ยังต้องมี Human Approval แยกต่างหาก

1. อ่าน `00_APPROVAL_AND_PRECEDENCE.md` เพื่อเข้าใจสถานะการอนุมัติและการแทนที่ข้อตกลงเดิม
2. อ่าน `01_PRODUCT_AND_UXUI.md` ก่อนอ่านแผนด้านเทคนิคทุกครั้ง
3. ตรวจสอบ `02_GAMEPLAY_CANON.md`, `03_ECONOMY_COMMERCE.md` และ `04_ARCHITECTURE_GOVERNANCE.md` เพื่อยืนยันขอบเขต
4. ใช้ `05_QUALITY_GATES.md` เป็นมาตรฐานการตรวจรับ และ `06_PROGRESS_REGISTER.md` ติดตามหลักฐาน
5. หลังได้รับอนุมัติ E12 และมีคำสั่งเริ่มงานอย่างเป็นทางการเมื่อ 2026-12-16 แล้ว เข้าสู่ R00 ได้; ตรวจรับทีละ milestone ตาม dependency และหลักฐานจริงใน `docs/production/PROGRESS_REGISTER.md`
6. ทุก phase ต้องใช้ระบบเดิมก่อน ตรวจสอบหลักฐานจริง และให้ Human ตรวจงานหน้าบ้านก่อนรับรอง Player-facing Feature

## File map

| File | Purpose |
|---|---|
| 00_APPROVAL_AND_PRECEDENCE.md | สถานะและลำดับอำนาจการตัดสินใจ |
| 01_PRODUCT_AND_UXUI.md | Product Constitution / Experience First |
| 02_GAMEPLAY_CANON.md | Gameplay contracts ฉบับย่อ |
| 03_ECONOMY_COMMERCE.md | Generous Economy, Gacha, Festivals, Mock Commerce |
| 04_ARCHITECTURE_GOVERNANCE.md | Architecture, save, content, skills, integration |
| 05_QUALITY_GATES.md | Evidence, visual reviews, performance, release gates |
| 06_PROGRESS_REGISTER.md | ตารางติดตามหลังการอนุมัติ (สถานะ execution ล่าสุดอยู่ใน `docs/production/PROGRESS_REGISTER.md`) |
| phases/R00–R11 | แผนราย phase พร้อมขอบเขตและเงื่อนไขตรวจรับ |

## ข้อจำกัด

ข้อจำกัดเชิงประวัติ: ตัวเลขในเอกสารฉบับ review (814 tests, 65 skills, 51 techniques ฯลฯ) เป็นสถานะที่รายงานไว้ก่อนหน้า ไม่ใช่ผลตรวจสอบของชุดเอกสารนี้. R00 ได้ audit ข้อเท็จจริงแล้วใน `docs/production/R00_BASELINE.md` (72 test files / 834 tests หลังการแก้รอบแรก, 65 skills, 51 techniques, native variants 60 = approved 52 + provisional 8). รายละเอียด E01–E04 ฉบับเต็มยังต้องกู้จากเอกสารต้นทาง (บันทึกใน backlog); ชุดนี้ไม่สร้างเลข Decision ID ย่อยที่ยังไม่ทราบ และไม่ถือผล simulation ที่ยังไม่ได้ execute เป็นผลผ่าน
