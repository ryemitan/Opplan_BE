FROM node:20.11.1

WORKDIR /app

COPY package*.json ./

RUN npm install -g @nestjs/cli

ADD https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem .

COPY . .

RUN npm ci

RUN ls -l 

RUN npm run build

EXPOSE 8443 

CMD [ "npm", "run", "start" ]