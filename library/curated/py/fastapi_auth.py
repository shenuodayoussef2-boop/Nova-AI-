# تسجيل ودخول بـ FastAPI: hash لكلمة السر + توكن JWT
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr

SECRET = "غيّر-المفتاح-ده-في-الإنتاج"
ALGO = "HS256"
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer()
app = FastAPI()
USERS = {}


class Signup(BaseModel):
    email: EmailStr
    password: str


@app.post("/signup", status_code=201)
def signup(body: Signup):
    if body.email in USERS:
        raise HTTPException(400, "البريد مستخدم بالفعل")
    if len(body.password) < 8:
        raise HTTPException(400, "كلمة السر لازم ٨ حروف على الأقل")
    USERS[body.email] = pwd.hash(body.password)
    return {"ok": True}


@app.post("/login")
def login(body: Signup):
    hashed = USERS.get(body.email)
    if not hashed or not pwd.verify(body.password, hashed):
        raise HTTPException(401, "البريد أو كلمة السر غلط")
    token = jwt.encode({"sub": body.email, "exp": datetime.now(timezone.utc) + timedelta(days=7)}, SECRET, algorithm=ALGO)
    return {"token": token}


def current_user(cred: HTTPAuthorizationCredentials = Depends(bearer)):
    try:
        payload = jwt.decode(cred.credentials, SECRET, algorithms=[ALGO])
    except jwt.PyJWTError:
        raise HTTPException(401, "التوكن غير صالح")
    return payload["sub"]


@app.get("/me")
def me(user: str = Depends(current_user)):
    return {"email": user}
