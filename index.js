const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express()
const cookieParser = require('cookie-parser')
const jwt = require('jsonwebtoken')
const port = process.env.PORT || 3000

// must be middleware use
app.use(cors({
    origin: ['http://localhost:5173'],
    credentials: true
}))
app.use(express.json())
app.use(cookieParser())
const logger = (req, res, next)=>{
    console.log('inside the logger middleware');
    next()
}

const verifyToken = (req, res, next)=>{
    const token = req?.cookies?.token
    console.log('cookie in the middleware', token);
    if(!token){
        return res.status(401).send({message: 'unauthorize'})
    }

    // token verify
    jwt.verify(token, process.env.DB_ACCESS_SECRET, (err, decoded)=>{
        if(err){
            console.log(err);
            return res.status(401).send({message: 'unauthorize'})
        }
        console.log('value in the token', decoded);
        req.decoded = decoded
        next()
        
    })

}


require('dotenv').config()

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.dqtrbnk.mongodb.net/?appName=Cluster0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        // Connect the client to the server	(optional starting in v4.7)
        await client.connect();
        // Send a ping to confirm a successful connection

        const jobsCollections = client.db('jobs-portal-project').collection('jobs')
        const jobsApplyCollections = client.db('jobs-portal-project').collection('applications')

        // jwt token related api
        app.post('/jwt', async(req, res)=>{
            const userData = req.body
            const token = jwt.sign(userData, process.env.DB_ACCESS_SECRET, {expiresIn: '1h'})
            res.cookie('token', token, {
                httpOnly: true,
                secure: false
            })
            res.send({success: true})
        })


        // jobs related api
        app.get('/jobs', async (req, res) => {
            const email = req.query.email
            const query = {}

            if (email) {

                query.hr_email = email
            }

            const result = await jobsCollections.find(query).toArray()
            res.send(result)
        })

         app.get('/jobs/applications', async (req, res) => {
            const email = req.query.email;
            const query = { hr_email: email }
            const jobs = await jobsCollections.find(query).toArray()

            // should use aggregate to have optimum data fetching
            for(const job of jobs){
                const applicationQuery = {jobId: job._id.toString() }
                const application_count = await jobsApplyCollections.countDocuments(applicationQuery)
                job.application_count = application_count
            }
            res.send(jobs)
        })

        app.get('/jobs/:id', async (req, res) => {
            const id = req.params.id
            const query = { _id: new ObjectId(id) }
            const result = await jobsCollections.findOne(query)
            res.send(result)
        })


        app.post('/jobs', async (req, res) => {
            const query = req.body;
            const result = await jobsCollections.insertOne(query)
            res.send(result)
        })

       
        // job apply related api

        app.get('/applications', logger, verifyToken, async (req, res) => {
            const email = req.query.email

            // console.log('inside application api:' , req.cookies);
            if(email !== req.decoded.email){
                return res.status(403).send({message: 'forbidden access'})
            }

            const query = { email: email }
            const result = await jobsApplyCollections.find(query).toArray()

            for (const application of result) {
                const jobId = application.jobId
                const jobQuery = { _id: new ObjectId(jobId) }
                const job = await jobsCollections.findOne(jobQuery)
                application.company = job.company
                application.title = job.title
                application.company_logo = job.company_logo
            }
            res.send(result)
        })

        app.get('/applications/job/:job_id', async (req, res) => {
            const job_id = req.params.job_id;
            const query = { jobId: job_id }
            const result = await jobsApplyCollections.find(query).toArray()
            res.send(result)
        })


        app.post('/applications', async (req, res) => {
            const query = req.body;
            const result = await jobsApplyCollections.insertOne(query)
            res.send(result)
        })

        app.patch('/applications/:id', async (req, res) => {
            const id = req.params.id;
            const filter = { _id: new ObjectId(id) }
            const updatedDoc = {
                $set: {
                    status: req.body.status
                }
            }
            const result = await jobsApplyCollections.updateOne(filter, updatedDoc)
            res.send(result)
        })


        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);



app.get('/', (req, res) => {
    res.send('job portal is running')
})

app.listen(port, () => {
    console.log(`job portal server is running port:${port}`);
})