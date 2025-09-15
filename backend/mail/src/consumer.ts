// import amqp from 'amqplib'
// import nodemailer from 'nodemailer'
// import dotenv from 'dotenv'

// dotenv.config()

// export const startSendOtpConsumer = async () => {
//     try {
//         const connection = await amqp.connect({
//             protocol: "amqp",
//             hostname: process.env.RABBITMQ_HOST,
//             port: 5672,
//             username: process.env.RABBITMQ_USER,
//             password: process.env.RABBITMQ_PASS
//         })
//         const channel = await connection.createChannel()

//         const queueName = "send-otp"

//         await channel.assertQueue(queueName , {durable: true})
//         console.log("Mail Service consumer started , listing for otp emails");
//         channel.consume(queueName, async(msg) => {
//             // console.log(JSON.parse(msg.content.toString()));
            
//             if(msg){
//                 try {
//                     const {to, subject, text} = JSON.parse(msg.content.toString())
//                     console.log(JSON.parse(msg.content.toString()));
                    

//                     const transporter = nodemailer.createTransport({
//                         host: "smtp.gmail.com",
//                         port: 465,
//                         auth: {
//                             user: process.env.GMAIL_USER,
//                             pass: process.env.GMAIL_PASS
//                         }
//                     })

//                     await transporter.sendMail({
//                         from: `Chat App <${process.env.GMAIL_USER}>`,
//                         to,
//                         subject,
//                         text: text
//                     })
//                     console.log(`Email sent to ${to} with subject "${subject}"`);
//                     channel.ack(msg)

//                 } catch (error) {
//                     console.log("Failed to send email", error);
//                 }
//             }
//         })
        
//     } catch (error) {
//         console.log("Filed to start rabitMq consumer",error);
        
//     }
// }
import amqp from 'amqplib'
import nodemailer from 'nodemailer'
import dotenv from 'dotenv'

dotenv.config()

export const startSendOtpConsumer = async () => {
    try {
        const connection = await amqp.connect({
            protocol: "amqp",
            hostname: process.env.RABBITMQ_HOST,
            port: 5672,
            username: process.env.RABBITMQ_USER,
            password: process.env.RABBITMQ_PASS
        })

        // Handle connection errors
        connection.on('error', (err) => {
            console.error('RabbitMQ connection error:', err);
        });

        connection.on('close', () => {
            console.log('RabbitMQ connection closed. Attempting to reconnect...');
            // Implement reconnection logic here if needed
            setTimeout(() => startSendOtpConsumer(), 5000);
        });

        const channel = await connection.createChannel()

        // Handle channel errors
        channel.on('error', (err) => {
            console.error('RabbitMQ channel error:', err);
        });

        const queueName = "send-otp"

        await channel.assertQueue(queueName, { durable: true })
        
        // Set prefetch to 1 to process one message at a time
        await channel.prefetch(1);
        
        console.log("Mail Service consumer started, listening for otp emails");

        // Create transporter outside the consumer for reuse
        const transporter = nodemailer.createTransport({
            host: "smtp.gmail.com",
            port: 465,
            secure: true, // true for 465, false for other ports
            auth: {
                user: process.env.GMAIL_USER,
                pass: process.env.GMAIL_PASS
            }
        })

        // Verify transporter configuration
        try {
            await transporter.verify();
            console.log('Email transporter is ready');
        } catch (error) {
            console.error('Email transporter verification failed:', error);
        }

        channel.consume(queueName, async (msg) => {
            if (!msg) {
                return;
            }

            try {
                // Parse message content
                const messageContent = msg.content.toString();
                console.log('Received message:', messageContent);
                
                const { to, subject, text } = JSON.parse(messageContent);

                // Validate required fields
                if (!to || !subject || !text) {
                    console.error('Missing required fields in message:', { to, subject, text });
                    channel.nack(msg, false, false); // Don't requeue invalid messages
                    return;
                }

                // Validate email format
                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (!emailRegex.test(to)) {
                    console.error('Invalid email format:', to);
                    channel.nack(msg, false, false); // Don't requeue invalid emails
                    return;
                }

                // Send email
                const mailOptions = {
                    from: `Chat App <${process.env.GMAIL_USER}>`,
                    to: to,
                    subject: subject,
                    text: text,
                    html: `
                        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                            <h2 style="color: #333;">${subject}</h2>
                            <p style="font-size: 16px; line-height: 1.5;">${text}</p>
                            <hr style="margin: 20px 0;">
                            <p style="color: #666; font-size: 12px;">This email was sent from Chat App</p>
                        </div>
                    `
                };

                const info = await transporter.sendMail(mailOptions);
                
                console.log(`Email sent successfully to ${to} with subject "${subject}"`);
                console.log('Message ID:', info.messageId);
                
                // Acknowledge the message only after successful sending
                channel.ack(msg);

            } catch (error) {
                console.error("Failed to send email:", error);
                
                // Check if it's a permanent failure or temporary
                if (error.code === 'EAUTH' || error.code === 'EENVELOPE' || error.responseCode >= 500) {
                    // Permanent failure - don't requeue
                    console.error('Permanent email failure, discarding message');
                    channel.nack(msg, false, false);
                } else {
                    // Temporary failure - requeue for retry
                    console.error('Temporary email failure, requeuing message');
                    channel.nack(msg, false, true);
                }
            }
        }, {
            noAck: false // Ensure manual acknowledgment
        });
        
    } catch (error) {
        console.error("Failed to start RabbitMQ consumer:", error);
        
        // Retry connection after delay
        setTimeout(() => {
            console.log('Retrying RabbitMQ connection...');
            startSendOtpConsumer();
        }, 5000);
    }
}