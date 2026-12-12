FROM node:22-bookworm-slim
WORKDIR /emulator
RUN npm install --global firebase-tools@14.27.0
COPY firebase.json .
CMD ["firebase","emulators:start","--only","auth","--project","demo-sevak"]
