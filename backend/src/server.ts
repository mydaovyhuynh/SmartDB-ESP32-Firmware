import {app} from './app';
import {config} from './config/env';


const PORT = 3000;

app.listen(PORT, () =>{
    console.log(`SmartDB backend server is running on port ${PORT}`);
})