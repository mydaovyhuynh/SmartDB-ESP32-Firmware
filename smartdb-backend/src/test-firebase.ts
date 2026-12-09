import { db} from './config/firebase';

async function testFirebase() {
    try{
        const docRef = db
        .collection('_connection_tests')
        .doc('backend_test');

        await docRef.set({
            testedAt: new Date(),
            message: 'Firebase to Backend connection successful'
        });

        console.log('Test document written successfully');

        const snapshot = await docRef.get();
        if(snapshot.exists){
            console.log('Retrieved document data:', snapshot.data());
        } else {
            console.log('No such document!');
        }
    } catch (error) {
        console.error('Error testing Firestore connection:', error);
        process.exitCode = 1;
    }       

}
testFirebase();
console.log("Firebase test file started");
    