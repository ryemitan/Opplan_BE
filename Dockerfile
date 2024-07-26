FROM node:20.15.1-slim

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

COPY . .

RUN npm ci

RUN ls -l 

RUN npm run build

EXPOSE 8443 

CMD [ "npm", "run", "start" ]