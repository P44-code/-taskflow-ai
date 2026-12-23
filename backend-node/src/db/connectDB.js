import mongoose from 'mongoose'


export async function connectDB(){
    try{
        const conn=await mongoose.connect(process.env.MONGO_URI);
        
       console.log("connected to the database")
    } catch (err) {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  }
}