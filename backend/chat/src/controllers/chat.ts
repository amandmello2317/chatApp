import axios from "axios";
import TryCatch from "../config/TryCatch.js";
import type { AuthenticatedRequest } from "../middleware/isAuth.js";
import { Chat } from "../models/Chat.js";
import { Message } from "../models/Messages.js";
import { getRecieverSocketId, io } from "../config/socket.js";

export const createNewChat = TryCatch(async (req: AuthenticatedRequest, res) => {
    const userId = req.user?._id;
    const { otherUserId } = req.body;

    if (!otherUserId) {
        return res.status(400).json({ message: "Other user ID is required" });
    }

    const existingChat = await Chat.findOne({
        users: { $all: [userId, otherUserId], $size: 2 }
    })

    if (existingChat) {
        return res.json({
            message: "Chat already exists",
            chat: existingChat
        })
    }

    const newChat = await Chat.create({
        users: [userId, otherUserId]
    })

    res.status(201).json({
        message: " New Chat created",
        chatId: newChat._id,
    })
})

export const getAllChats = TryCatch(async (req: AuthenticatedRequest, res) => {
    const userId = req.user?._id
    if (!userId) {
        return res.status(401).json({ message: "User Id missing" })
    }
    const chats = await Chat.find({ users: userId }).sort({ updatedAt: -1 })

    const chatWithUserData = await Promise.all(chats.map(async (chat) => {
        const otherUserId = chat.users.find(id => id !== userId)

        const unseenCount = await Message.countDocuments({
            chatId: chat._id,
            sender: {
                $ne: userId
            },
            seen: false
        })

        try {
            const { data } = await axios.get(`${process.env.USER_SERVICE_URL}/api/v1/user/${otherUserId}`)
            return {
                user: data,
                chat: {
                    ...chat.toObject(),
                    latestMessage: chat.latestMessage || null,
                    unseenCount
                }
            }
        } catch (error) {
            console.log(error);
            return {
                user: {
                    _id: otherUserId,
                    name: "Unknown User",
                },
                chat: {
                    ...chat.toObject(),
                    latestMessage: chat.latestMessage || null,
                    unseenCount
                }
            }

        }
    }))
    res.json({
        chats: chatWithUserData
    })
})

export const sendMessage = TryCatch(async (req: AuthenticatedRequest, res) => {
    const senderId = req.user?._id
    const { chatId, text } = req.body
    const imageFile = req.file
    console.log(imageFile);
    
    

    if (!senderId) {
        return res.status(401).json({ message: "unauthorized" })
    }
    if (!chatId) {
        return res.status(400).json({ message: "chatId Required" })
    }

    if (!text && !imageFile) {
        return res.status(400).json({ message: "Message content is required" })
    }

    // Proceed with sending the message

    const chat = await Chat.findById(chatId)
    if (!chat) {
        return res.status(404).json({ message: "Chat not found" })
    }

    const isUserInChat = chat.users.some((userId) => userId.toString() === senderId.toString())
    if (!isUserInChat) {
        return res.status(403).json({ message: "User is not a participant in this chat" })
    }

    const otherUserId = chat.users.find((userId) => userId.toString() !== senderId.toString())
    if (!otherUserId) {
        return res.status(404).json({ message: "Other user not found" })
    }

    // socket setUp 

    const reciverSocketId = getRecieverSocketId(otherUserId.toString())
    let isReciverInChatRoom = false

    if(reciverSocketId) {
        const reciverSocket = io.sockets.sockets.get(reciverSocketId)
        if(reciverSocket && reciverSocket.rooms.has(chatId)) {
            isReciverInChatRoom = true
        }
    }

    let messageData: any = {
        chatId: chatId,
        sender: senderId,
        seen: isReciverInChatRoom,
        seenAt: isReciverInChatRoom ? new Date() : undefined,
    }

    if (imageFile) {
        messageData.image = {
            url: imageFile.path,
            publicId: imageFile.filename
        }
        messageData.messageType = "image"
        messageData.text = text || ""
    } else {
        messageData.text = text
        messageData.messageType = "text"
    }

    const message = new Message(messageData)
    const savedMessage = await message.save()

    const latestMessageText = await imageFile ? "📷  Image" : text

    await Chat.findByIdAndUpdate(chatId, {
        latestMessage: {
            text: latestMessageText,
            sender: senderId,
        },
        updatedAt: new Date()
    }, { new: true })

    //emit to sockets

    io.to(chatId).emit("newMessage" , savedMessage)

    if(reciverSocketId) {
        io.to(reciverSocketId).emit("newMessage", savedMessage)
    }

    const senderSocketId = getRecieverSocketId(senderId.toString())

    if(senderSocketId){
        io.to(senderSocketId).emit("newMessage", savedMessage)
    }

    if(isReciverInChatRoom && senderSocketId) {
        io.to(senderSocketId).emit("messagesSeen" , {
            chatId: chatId,
            seenBy:otherUserId,
            messageIds : [savedMessage._id]

        })
    }

    res.status(201).json({
        message: savedMessage,
        sender: senderId
    })
})

export const getMessagesByChat = TryCatch(async (req: AuthenticatedRequest, res) => {
    const userId = req.user?._id;
    const { chatId } = req.params;

    if (!userId) {
        return res.status(401).json({ message: "unauthorized" });
    }
    if (!chatId) {
        return res.status(400).json({ message: "Chat ID is required" });
    }

    const chat = await Chat.findById(chatId);

    if (!chat) {
        return res.status(404).json({ message: "Chat not found" });
    }
    const isUserInChat = chat.users.some((userId) => userId.toString() === userId.toString())
    if (!isUserInChat) {
        return res.status(403).json({ message: "User is not a participant in this chat" })
    }
    const messagesToMarkSeen = await Message.find({
        chatId: chatId,
        sender: {
            $ne: userId
        },
        seen: false
    })

    await Message.updateMany({
        chatId: chatId,
        sender: {
            $ne: userId
        },
        seen: false
    }, {
        seen: true,
        seenAt: new Date()
    })

    const messages = await Message.find({ chatId: chatId }).sort({ createdAt: 1 })

    const otherUserId = chat.users.find((id) => id.toString() !== userId.toString());


    try {
        const { data } = await axios.get(`${process.env.USER_SERVICE_URL}/api/v1/user/${otherUserId}`)
        if (!otherUserId) {
           return res.status(400).json({ message: "No other user" })
        }

        //Socket work
        if(messagesToMarkSeen.length > 0) {
            const otherUserSocketId = getRecieverSocketId(otherUserId.toString())
            if(otherUserSocketId) {
                io.to(otherUserSocketId).emit("messagesSeen", {
                    chatId:chatId,
                    seenBy: userId,
                    messageIds: messagesToMarkSeen.map((msg) => msg._id)
                })
            }
        } 

        res.json({
            message: messages,
            user: data
        })
    } catch (error) {
        console.log(error);
        res.json({ messages, user: { _id: otherUserId, name: "Unknown User" } })

    }
})
