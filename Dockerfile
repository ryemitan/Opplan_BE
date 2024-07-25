FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

COPY . .

RUN npm ci

RUN ls -l 
RUN ls -l certs

RUN npm run build

EXPOSE 8443 

CMD [ "npm", "run", "start" ]