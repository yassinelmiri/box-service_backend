const nodemailer = require('nodemailer');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_URL,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.AUTH_EMAIL,
    pass: process.env.AUTH_PASSWORD,
  },
});

transporter.verify((error, success) => {
  if (error) {
    console.log('Error in nodemailer');
    console.log(error);
  } else {
    console.log('Server is ready to send Mails');
    console.log(success);
  }
});

export const sendVerificationEmail = async ({
  id,
  email_address,
  subject,
  html,
}) =>
  //   res,
  {
    //   const appUrl = process.env.APP_URL;
    const uniqueString = uuidv4() + id;

    const mailOptions = {
      from: process.env.AUTH_EMAIL,
      to: email_address,
      subject: subject,
      html: html,
    };

    bcrypt.hash(uniqueString, 10).then((hashedUniqueString) => {
      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          //   res.status(400).send('error while sending email');
        } else {
        }
      });
    });
  };

export const sendEmailWithPDF = async ({
  to,
  subject,
  html,
  pdf,
  filename = 'document.pdf',
  isPath = false,
}) => {
  const attachment = isPath
    ? { filename, path: pdf, contentType: 'application/pdf' }
    : { filename, content: pdf, contentType: 'application/pdf' };

  const mailOptions = {
    from: process.env.AUTH_EMAIL,
    to,
    subject,
    html,
    attachments: [attachment],
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent:', info.response);
  } catch (err) {
    console.error('❌ Error sending email:', err);
    throw err;
  }
};

module.exports = { sendVerificationEmail, sendEmailWithPDF };
