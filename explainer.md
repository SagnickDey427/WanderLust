# It is a general guide doc to explain concepts in this project.

## How does passport helps in authentication
Passport works alongwith express-session . 
- User logs in , passport validates the user credentials.
- If they are ok, then passport adds the user mongoose objectId to the current session using .serialise() method.
- On next HTTP request, then passport reads the id from there and fetched the user details from db.
- Then saves the user doc as req.user using .deserialise() method.