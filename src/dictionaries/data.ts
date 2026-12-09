/* Curated, commonly occurring Indian names and places. Extend them with your own lists via the options. */

export const INDIAN_FIRST_NAMES: readonly string[] = [
  // male
  'Aarav', 'Aaryan', 'Abhay', 'Abhijit', 'Abhinav', 'Abhishek', 'Aditya', 'Ajay', 'Ajit', 'Akash', 'Akhil', 'Akshay',
  'Alok', 'Aman', 'Amar', 'Amit', 'Amitabh', 'Anand', 'Anil', 'Animesh', 'Anirudh', 'Ankit', 'Ankur', 'Anoop', 'Anshul',
  'Anuj', 'Anurag', 'Arjun', 'Arnav', 'Arun', 'Arvind', 'Ashish', 'Ashok', 'Ashwin', 'Atul', 'Ayush', 'Balaji', 'Bharat',
  'Bhaskar', 'Bhavesh', 'Chandan', 'Chetan', 'Chirag', 'Darshan', 'Deepak', 'Dev', 'Devendra', 'Dhananjay', 'Dhiraj',
  'Dhruv', 'Dilip', 'Dinesh', 'Gaurav', 'Girish', 'Gopal', 'Govind', 'Gurpreet', 'Hardik', 'Harish', 'Harsh', 'Harshad',
  'Hemant', 'Himanshu', 'Hitesh', 'Ishaan', 'Jagdish', 'Jai', 'Jatin', 'Jayant', 'Jayesh', 'Jitendra', 'Kamal', 'Kapil',
  'Karan', 'Karthik', 'Kartik', 'Kaushik', 'Ketan', 'Kishore', 'Krishna', 'Kunal', 'Lalit', 'Laxman', 'Lokesh', 'Madhav',
  'Mahesh', 'Manish', 'Manoj', 'Mayank', 'Mohan', 'Mohit', 'Mukesh', 'Murali', 'Naveen', 'Nikhil', 'Nilesh', 'Nitin',
  'Nitish', 'Omkar', 'Pankaj', 'Paras', 'Pawan', 'Prabhat', 'Pradeep', 'Prakash', 'Pranav', 'Prasad', 'Prashant',
  'Praveen', 'Prem', 'Puneet', 'Rahul', 'Rajat', 'Rajeev', 'Rajendra', 'Rajesh', 'Rajiv', 'Rakesh', 'Ramesh', 'Ranjit',
  'Ravi', 'Rishabh', 'Ritesh', 'Rohan', 'Rohit', 'Sachin', 'Sagar', 'Sahil', 'Sai', 'Samir', 'Sandeep', 'Sanjay',
  'Santosh', 'Sarthak', 'Satish', 'Saurabh', 'Shailesh', 'Shankar', 'Shashank', 'Shivam', 'Shiv', 'Shreyas', 'Shubham',
  'Siddharth', 'Sneh', 'Soham', 'Srinivas', 'Subhash', 'Sudhir', 'Sumit', 'Sunil', 'Suraj', 'Suresh', 'Sushil',
  'Tarun', 'Tejas', 'Tushar', 'Uday', 'Umesh', 'Utkarsh', 'Vaibhav', 'Varun', 'Vedant', 'Venkat', 'Vijay', 'Vikas',
  'Vikram', 'Vimal', 'Vinay', 'Vineet', 'Vinod', 'Vipin', 'Vishal', 'Vishnu', 'Vivek', 'Yash', 'Yogesh', 'Yuvraj',
  'Arijit', 'Debashish', 'Sourav', 'Subhajit', 'Anirban', 'Partha', 'Biswajit', 'Mohammed', 'Mohammad', 'Imran', 'Irfan',
  'Salman', 'Faisal', 'Arif', 'Asif', 'Javed', 'Rizwan', 'Sameer', 'Zaid', 'Harpreet', 'Manpreet', 'Jaspreet',
  'Gurmeet', 'Balwinder', 'Kuldeep', 'Navjot', 'Senthil', 'Murugan', 'Karthikeyan', 'Prabhu', 'Ramanathan', 'Arumugam',
  'Ganesh', 'Raghav', 'Raghu', 'Sreenivas', 'Naresh', 'Hari', 'Joseph', 'Thomas', 'Mathew', 'Jacob', 'Anthony',
  // female
  'Aarti', 'Aditi', 'Aishwarya', 'Akanksha', 'Alka', 'Amrita', 'Ananya', 'Anita', 'Anjali', 'Ankita', 'Anu', 'Anupama',
  'Anushka', 'Aparna', 'Archana', 'Arpita', 'Asha', 'Ayesha', 'Bhavana', 'Bhavna', 'Chitra', 'Deepa', 'Deepika',
  'Devika', 'Diksha', 'Divya', 'Durga', 'Fatima', 'Gauri', 'Gayatri', 'Geeta', 'Geetha', 'Hema', 'Isha', 'Ishita',
  'Jaya', 'Jyoti', 'Kajal', 'Kavita', 'Kavya', 'Khushi', 'Kiran', 'Komal', 'Kriti', 'Lakshmi', 'Lata', 'Madhu',
  'Madhuri', 'Mamta', 'Manisha', 'Meena', 'Meera', 'Megha', 'Monika', 'Nandini', 'Neelam', 'Neha', 'Nidhi', 'Nikita',
  'Nisha', 'Pallavi', 'Pooja', 'Poonam', 'Prachi', 'Pragya', 'Preeti', 'Priya', 'Priyanka', 'Radha', 'Radhika', 'Rani',
  'Rashmi', 'Rekha', 'Renu', 'Ritu', 'Riya', 'Roshni', 'Ruchi', 'Rupa', 'Sadhana', 'Sakshi', 'Sangeeta', 'Sapna',
  'Sarita', 'Seema', 'Shalini', 'Shikha', 'Shilpa', 'Shivani', 'Shraddha', 'Shreya', 'Shruti', 'Shweta', 'Simran',
  'Smita', 'Sneha', 'Sonal', 'Sonali', 'Sonia', 'Sudha', 'Suman', 'Sunita', 'Supriya', 'Surbhi', 'Sushma', 'Swati',
  'Tanvi', 'Tanya', 'Trisha', 'Usha', 'Vandana', 'Vidya', 'Vrinda', 'Yamini', 'Zara', 'Zoya', 'Nazia', 'Farah',
  'Rubina', 'Shabnam', 'Gurleen', 'Harleen', 'Jasleen', 'Mousumi', 'Payel', 'Rituparna', 'Sushmita', 'Kalyani',
  'Revathi', 'Saranya', 'Lavanya', 'Bhavya', 'Mary', 'Annie', 'Reshma', 'Shobha', 'Padma', 'Savitri', 'Uma',
];

export const INDIAN_SURNAMES: readonly string[] = [
  'Agarwal', 'Aggarwal', 'Ahmed', 'Ahuja', 'Ali', 'Arora', 'Bajaj', 'Banerjee', 'Bansal', 'Basu', 'Bhagat', 'Bhalla',
  'Bhardwaj', 'Bhatia', 'Bhatt', 'Bhattacharya', 'Bose', 'Chakraborty', 'Chatterjee', 'Chaudhary', 'Chauhan', 'Chawla',
  'Chopra', 'Das', 'Dasgupta', 'Desai', 'Deshmukh', 'Deshpande', 'Dhillon', 'Dixit', 'Dubey', 'Dutta', 'Gandhi',
  'Ganguly', 'Garg', 'Ghosh', 'Gill', 'Goel', 'Gokhale', 'Goswami', 'Goyal', 'Grewal', 'Gupta', 'Hegde', 'Iyer',
  'Iyengar', 'Jain', 'Jha', 'Joshi', 'Kakkar', 'Kamath', 'Kapoor', 'Kaur', 'Khan', 'Khanna', 'Khatri', 'Kohli',
  'Krishnan', 'Kulkarni', 'Kumar', 'Kumari', 'Lal', 'Mahajan', 'Malhotra', 'Malik', 'Mehra', 'Mehta', 'Menon',
  'Mishra', 'Mittal', 'Modi', 'Mukherjee', 'Murthy', 'Nair', 'Naidu', 'Naik', 'Narayan', 'Nayak', 'Pandey', 'Pandit',
  'Parekh', 'Patel', 'Patil', 'Pillai', 'Prasad', 'Qureshi', 'Rai', 'Rajput', 'Ram', 'Rao', 'Rathore', 'Rawat',
  'Reddy', 'Roy', 'Sahu', 'Saini', 'Saxena', 'Sen', 'Sengupta', 'Seth', 'Sethi', 'Shah', 'Sharma', 'Shetty', 'Shinde',
  'Shukla', 'Siddiqui', 'Singh', 'Sinha', 'Srivastava', 'Subramanian', 'Suri', 'Swamy', 'Thakur', 'Tiwari', 'Trivedi',
  'Tripathi', 'Upadhyay', 'Varma', 'Verma', 'Vyas', 'Yadav', 'Pawar', 'Jadhav', 'Gaikwad', 'Kadam', 'More', 'Salunkhe',
  'Chavan', 'Bhosale', 'Sawant', 'Rane', 'Naidu', 'Chowdhury', 'Choudhury', 'Mondal', 'Mandal', 'Pal', 'Saha',
  'Sarkar', 'Biswas', 'Mahato', 'Pradhan', 'Mohanty', 'Panda', 'Behera', 'Rath', 'Sahoo', 'Patnaik', 'Nanda',
  'Sandhu', 'Sidhu', 'Brar', 'Randhawa', 'Bajwa', 'Ansari', 'Sheikh', 'Shaikh', 'Hussain', 'Rizvi', 'Syed', 'Mirza',
  'Pathan', 'Fernandes', 'Fernandez', 'DSouza', "D'Souza", 'Dsouza', 'Pinto', 'Rodrigues', 'Gomes', 'Dcosta',
  "D'Costa", 'Mathew', 'Thomas', 'George', 'Varghese', 'Kurian', 'Abraham', 'Chacko', 'Raman', 'Natarajan',
  'Venkatesh', 'Ramachandran', 'Balasubramanian', 'Gopalan', 'Sundaram', 'Rangan', 'Hegde', 'Bhat', 'Shenoy', 'Kini',
  'Pai', 'Prabhu', 'Acharya', 'Achari', 'Kashyap', 'Bisht', 'Negi', 'Rana', 'Thapa', 'Gurung', 'Tamang', 'Lepcha',
  'Bora', 'Baruah', 'Gogoi', 'Kalita', 'Hazarika', 'Saikia', 'Shrivastava', 'Awasthi', 'Bajpai', 'Chaturvedi',
  'Dwivedi', 'Mathur', 'Nigam', 'Pathak', 'Purohit', 'Soni', 'Tandon', 'Vohra', 'Wadhwa',
];

export const INDIAN_CITIES: readonly string[] = [
  'Mumbai', 'Bombay', 'Delhi', 'New Delhi', 'Bengaluru', 'Bangalore', 'Hyderabad', 'Ahmedabad', 'Chennai', 'Madras',
  'Kolkata', 'Calcutta', 'Pune', 'Surat', 'Jaipur', 'Lucknow', 'Kanpur', 'Nagpur', 'Indore', 'Thane', 'Bhopal',
  'Visakhapatnam', 'Vizag', 'Patna', 'Vadodara', 'Baroda', 'Ghaziabad', 'Ludhiana', 'Agra', 'Nashik', 'Faridabad',
  'Meerut', 'Rajkot', 'Varanasi', 'Srinagar', 'Aurangabad', 'Dhanbad', 'Amritsar', 'Navi Mumbai', 'Allahabad',
  'Prayagraj', 'Ranchi', 'Howrah', 'Coimbatore', 'Jabalpur', 'Gwalior', 'Vijayawada', 'Jodhpur', 'Madurai', 'Raipur',
  'Kota', 'Guwahati', 'Chandigarh', 'Solapur', 'Hubli', 'Dharwad', 'Mysuru', 'Mysore', 'Tiruchirappalli', 'Trichy',
  'Bareilly', 'Aligarh', 'Tiruppur', 'Gurugram', 'Gurgaon', 'Moradabad', 'Jalandhar', 'Bhubaneswar', 'Salem',
  'Warangal', 'Thiruvananthapuram', 'Trivandrum', 'Bhiwandi', 'Saharanpur', 'Gorakhpur', 'Guntur', 'Bikaner',
  'Amravati', 'Noida', 'Greater Noida', 'Jamshedpur', 'Bhilai', 'Cuttack', 'Firozabad', 'Kochi', 'Cochin', 'Ernakulam',
  'Nellore', 'Bhavnagar', 'Dehradun', 'Durgapur', 'Asansol', 'Rourkela', 'Nanded', 'Kolhapur', 'Ajmer', 'Gulbarga',
  'Kalaburagi', 'Jamnagar', 'Ujjain', 'Loni', 'Siliguri', 'Jhansi', 'Ulhasnagar', 'Jammu', 'Sangli', 'Mangaluru',
  'Mangalore', 'Erode', 'Belagavi', 'Belgaum', 'Tirunelveli', 'Gaya', 'Udaipur', 'Kozhikode', 'Calicut', 'Akola',
  'Kurnool', 'Bokaro', 'Bellary', 'Patiala', 'Agartala', 'Bhagalpur', 'Latur', 'Dhule', 'Korba', 'Bhilwara',
  'Rajahmundry', 'Tirupati', 'Muzaffarpur', 'Mathura', 'Kollam', 'Bilaspur', 'Shahjahanpur', 'Thrissur', 'Alwar',
  'Panipat', 'Darbhanga', 'Karnal', 'Rohtak', 'Hisar', 'Sonipat', 'Bathinda', 'Shimla', 'Manali', 'Haridwar',
  'Rishikesh', 'Nainital', 'Panaji', 'Margao', 'Vasco da Gama', 'Pondicherry', 'Puducherry', 'Shillong', 'Imphal',
  'Aizawl', 'Kohima', 'Itanagar', 'Gangtok', 'Port Blair', 'Silvassa', 'Daman', 'Leh', 'Kargil', 'Vellore', 'Hosur',
  'Thanjavur', 'Kanchipuram', 'Kakinada', 'Anantapur', 'Karimnagar', 'Nizamabad', 'Khammam', 'Secunderabad',
  'Navsari', 'Anand', 'Gandhinagar', 'Mehsana', 'Bharuch', 'Vapi', 'Satara', 'Ratnagiri', 'Jalgaon', 'Ahmednagar',
  'Chandrapur', 'Wardha', 'Sagar', 'Rewa', 'Satna', 'Ratlam', 'Dewas', 'Haldwani', 'Roorkee', 'Muzaffarnagar',
  'Ayodhya', 'Faizabad', 'Sultanpur', 'Hapur', 'Etawah', 'Mirzapur', 'Bulandshahr', 'Sambalpur', 'Berhampur', 'Puri',
  'Balasore', 'Kharagpur', 'Bardhaman', 'Malda', 'Haldia', 'Dibrugarh', 'Jorhat', 'Silchar', 'Tezpur',
];

export const INDIAN_STATES: readonly string[] = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Orissa', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
  'UP', 'MP', 'TN', 'AP', 'MH', 'KA', 'WB',
];

/** Words that end a street name, used to spot unlabelled addresses. */
export const STREET_WORDS: readonly string[] = [
  'Road', 'Rd', 'Street', 'St', 'Marg', 'Path', 'Lane', 'Gali', 'Nagar', 'Colony', 'Sector', 'Layout', 'Enclave',
  'Vihar', 'Puram', 'Bagh', 'Chowk', 'Bazaar', 'Bazar', 'Market', 'Apartment', 'Apartments', 'Society', 'Residency',
  'Towers', 'Tower', 'Heights', 'Complex', 'Mohalla', 'Wadi', 'Peth', 'Halli', 'Palya', 'Cross', 'Main', 'Avenue',
  'Extension', 'Block', 'Phase', 'Pocket', 'Village', 'Taluka', 'Tehsil', 'Ward', 'Galli', 'Basti', 'Para', 'Pally',
  'Kunj', 'Niwas', 'Nivas', 'Bhavan', 'Bhawan', 'Sadan', 'Chawl',
];

/**
 * Capitalised words that often follow a first name but are not surnames
 * (places, organisations, days and months), so "Ram Mandir" or "Sai Hospital" isn't masked as a name.
 */
export const NAME_STOPWORDS: readonly string[] = [
  'Road', 'Street', 'Marg', 'Nagar', 'Colony', 'Sector', 'Mandir', 'Temple', 'Masjid', 'Church', 'Gurudwara',
  'Hospital', 'Clinic', 'School', 'College', 'University', 'Bank', 'Ltd', 'Limited', 'Pvt', 'Private', 'Enterprises',
  'Traders', 'Industries', 'Store', 'Stores', 'Medical', 'Pharma', 'Motors', 'Jewellers', 'Sweets', 'Hotel',
  'Restaurant', 'Dhaba', 'Bhavan', 'Bhawan', 'Chowk', 'Park', 'Garden', 'Station', 'Airport', 'Express', 'Mail',
  'Travels', 'Tours', 'Group', 'Foundation', 'Trust', 'Society', 'Apartment', 'Apartments', 'Towers', 'Complex',
  'Market', 'Mall', 'Plaza', 'Cinema', 'Theatre', 'Ji', 'Jayanti', 'Navami', 'Puja', 'Pooja', 'Mahal', 'Fort',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March',
  'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'India', 'Indian', 'The',
  'And', 'Or', 'Is', 'Was', 'Has', 'Will', 'Can', 'To', 'In', 'At', 'On', 'For', 'From', 'With', 'Please', 'Thanks',
];
