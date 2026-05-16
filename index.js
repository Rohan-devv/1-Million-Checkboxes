    import express from "express";
    import http from "node:http"; 
    import path from "node:path" 

    import {Server} from "socket.io"  
    
    import {publisher, subscriber, redis} from "./redis-connection.js"
    import { channel } from "node:diagnostics_channel";

    const CHECKBOX_SIZE = 100 
    const CHECKBOX_STATE_KEY = 'checkbox-statev2' 

    const rateLimitingHashMap = new Map()

    

    async function main() {
      const PORT = process.env.port ?? 8000  

      const app = express();
      const io = new Server()
      
      const server = http.createServer(app) 
      io.attach(server) 

      await subscriber.subscribe("internal:server:checkbox:change") 
      subscriber.on('message', (channel, message) => {
        if(channel === "internal:server:checkbox:change"){
          const {index, checked} = JSON.parse(message) 
          //state.checkboxes[index] = checked 
          io.emit("server:checkbox:change", {index, checked})


        }
      })
      // socket handlers 
      
      io.on("connection", (socket) => {
        console.log(`socket connected`,{id: socket.id}) 

        socket.on('client:checkbox:change', async (data) => { 
          console.log(`Socket: ${socket.id}:client:checkbox:change`, data) 

          const lastOperationTime = rateLimitingHashMap.get(socket.id)

          if(lastOperationTime){
            const timeElapsed = Date.now() - lastOperationTime 
            if(timeElapsed < 5.5 * 1000){
              socket.emit('server:error', {error: "please wait for 5 sec! "})
              return
            }

          }
            rateLimitingHashMap.set(socket.id, Date.now())
          
          
          // jab bhi freontend data dega redis ko btao
          const existingState = await redis.get(CHECKBOX_STATE_KEY)
          if(existingState){
            const remoteData = JSON.parse(existingState) 
            remoteData[data.index] = data.checked
            await redis.set(CHECKBOX_STATE_KEY, JSON.stringify(remoteData))
          }else{
            await redis.set(CHECKBOX_STATE_KEY, JSON.stringify(new Array(CHECKBOX_SIZE).fill(false)))
          }

          await publisher.publish("internal:server:checkbox:change", 
            JSON.stringify(data)
          )
          //io.emit("server:checkbox:change", data)// We use direct socket emission for low-latency local updates and Redis Pub/Sub for horizontal scaling consistency
          // state.checkboxes[data.index] = data.checked

        })
      })
      
      
    // express server 
      app.use(express.static(path.resolve("./public")))

      app.get("/health", (req, res) => {
        res.json({ message: "heathy server " });
      }); 

      app.get("/checkboxes", async (req, res) => {

        const existingState = await redis.get(CHECKBOX_STATE_KEY)
        if(existingState){
          const remoteData = JSON.parse(existingState)
          return res.json({checkboxes: remoteData})
        }
        res.json({ checkboxes : new Array(CHECKBOX_SIZE).fill(false)})
      })

      server.listen(PORT, (req, res) => {
        console.log(`server is running on port ${PORT}`);
      });
    }

    main();
