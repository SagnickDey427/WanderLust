module.exports = (fn)=>{
    return (req,res,next)=>{
        fn(req,res,next).catch((err)=>next(err));
    }
}

// It takes an async handler and returns a new handler where if any rejected promise error occurs , it forwards it to the error-handling middleware