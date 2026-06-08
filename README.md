# AI Demo Project

Simple AI project with backend and frontend.

## Prerequisites
- Node.js (v14+)
- npm
- Git

## Setup

1. Clone the repo
```
git clone [https://github.com/Zackary-YY/aidemo001.git](https://github.com/Zackary-YY/aidemo001/)
cd aidemo001
```

2. Backend
```
cd backend
npm install
npm run start   # or: npm run dev if using nodemon
```

3. Frontend
```
cd ../frontend
npm install
npm run start   # or: npm run dev
```

4. Environment
Create a `.env` file in `backend/` with required variables (example):
```
PORT=3000
DATABASE_URL=your_database_url
API_KEY=your_api_key
```

5. Testing
```
# from project root or backend as appropriate
npm run test
```

6. Deployment (basic)
Build frontend:
```
cd frontend
npm run build
```
Serve frontend artifacts with a static server or deploy to Vercel/Netlify. Deploy backend to Heroku/Vercel/AWS using standard steps.

## Project structure
- backend/ — server code, APIs, model integration
- frontend/ — web UI
- logs/ — application logs (excluded from repo via .gitignore)

## Contributing
1. Fork the repository  
2. Create a branch: `git checkout -b feature/your-feature`  
3. Commit changes: `git commit -m "Add your feature"`  
4. Push: `git push origin feature/your-feature`  
5. Open a pull request

## License
Specify your license here (e.g., MIT).

## Notes
Replace `YOUR_USERNAME`, env values, and scripts with actual names for your project.
