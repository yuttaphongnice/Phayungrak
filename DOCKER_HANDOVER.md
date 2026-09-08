# 🐳 คู่มือการรันระบบด้วย Docker (Docker Handover Guide)

โปรเจกต์ **PHAYUNG RAK - Smart Walking Stick Dashboard** ได้รับการจัดเตรียมไฟล์ Docker สำหรับส่งมอบและนำไป Deploy บน Server / Cloud เรียบร้อยแล้ว

---

## 📁 ไฟล์ที่เกี่ยวข้องกับ Docker ในโปรเจกต์

1. **`Dockerfile`**: Multi-stage build (Node.js 20 Alpine เพื่อคอมไพล์ Vite + Nginx Alpine เป็น Web Server น้ำหนักเบา)
2. **`docker-compose.yml`**: ไฟล์ตั้งค่ารัน Container ได้ในคำสั่งเดียว
3. **`nginx.conf`**: การตั้งค่า Nginx Web Server สำหรับ SPA React Router, Gzip Compression, และ Caching
4. **`.dockerignore`**: ละเว้นไฟล์ที่ไม่จำเป็น เพื่อให้การ Build รวดเร็วและ Image มีขนาดเล็ก
5. **`.env.example`**: ตัวอย่างการตั้งค่า Environment Variable (`VITE_GOOGLE_SCRIPT_URL`, `VITE_GOOGLE_SCRIPT_API_KEY`)

---

## 🚀 วิธีการรันระบบ (สำหรับทีมที่รับมอบงาน)

### วิธีที่ 1: รันด้วย Docker Compose (แนะนำ สะดวกที่สุด)

1. คัดลอกไฟล์ `.env.example` เป็น `.env` (หรือใช้ `.env` เดิม):
   ```bash
   cp .env.example .env
   ```
2. สั่ง Build และรัน Container:
   ```bash
   docker compose up -d --build
   ```
3. เข้าใช้งานผ่านเบราว์เซอร์ได้ที่:
   ```
   http://localhost
   ```
   *(หรือ `http://IP_SERVER` บนเครื่อง Server)*

---

### วิธีที่ 2: รันด้วย Docker Command โดยตรง

1. **Build Image:**
   ```bash
   docker build \
     --build-arg VITE_GOOGLE_SCRIPT_URL="https://script.google.com/macros/s/AKfycbzcZD3p20miLRsxbWnBE9VfF9t34n_ym37mZzKS6xolqOer8beJTqxDDJA0EI4jl-7H/exec" \
     --build-arg VITE_GOOGLE_SCRIPT_API_KEY="YOUR_OWN_LONG_RANDOM_SECRET" \
     -t phayungrak-dashboard .
   ```

2. **Run Container:**
   ```bash
   docker run -d -p 80:80 --name phayungrak-dashboard --restart always phayungrak-dashboard
   ```

---

## 🛠 คำสั่งจัดการ Container ที่เป็นประโยชน์

* **ดูสถานะ Container:**
  ```bash
  docker compose ps
  ```
* **ดู Logs ของระบบ:**
  ```bash
  docker compose logs -f
  ```
* **หยุดการทำงาน:**
  ```bash
  docker compose down
  ```
* **Restart ระบบ:**
  ```bash
  docker compose restart
  ```
