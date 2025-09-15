import { Socket, Server } from 'socket.io'
import http from 'http'
import express from 'express'

const app = express()

const server = http.createServer(app)


const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
})

const userSocketMap: Record<string, string> = {}

export const getRecieverSocketId = (reciverId : string ) : string | undefined => {
return userSocketMap[reciverId]
}

io.on("connection", (socket: Socket) => {
    console.log("User Connected", socket.id);

    const userId = socket.handshake.query.userId as string | undefined;
    if (userId && userId !== "undefined") {
        userSocketMap[userId] = socket.id;
        console.log(`User ${userId} connected with socket ID ${socket.id}`);

    }

    io.emit("getOnlineUsers", Object.keys(userSocketMap));

    if (userId) {
        socket.join(userId)
    }

    socket.on("typing", (data) => {
        console.log(`User ${data.userId} is typing in chat ${data.chatId}`);
        socket.to(data.chatId).emit("userTyping", {
            chatId: data.chatId,
            userId: data.userId
        })

    })

    socket.on("stopTyping", (data) => {
        console.log(`User with this ${data.userId} stoped typing in chat with ${data.chatId}`);
        socket.to(data.chatId).emit("userStoppedTyping", {
            chatId: data.chatId,
            userId: data.userId
        })

    })

    socket.on("joinChat", (chatId) => {
        socket.join(chatId)
        console.log(`User ${userId} joinded a room ${chatId}`);
        
    })

    socket.on("leaveChat", (chatId) => {
        socket.leave(chatId)
        console.log(`User ${userId} left the chat room ${chatId}`);

    })




    socket.on("disconnect", () => {
        console.log("User Disconnected", socket.id);
        if (userId) {
            delete userSocketMap[userId];
            console.log(`User ${userId} disconnected from socket ID ${socket.id}`);
            io.emit("getOnlineUsers", Object.keys(userSocketMap));
        }
    })

    socket.on("connect_error", (error) => {
        console.log("Connection Error:", error.message);
    })
})


export { app, server, io }