const webcam = document.getElementById('webcam');
const captureBtn = document.getElementById('capture-btn');
const trainBtn = document.getElementById('train-btn');
const imageContainer = document.getElementById('image-container');

let dataset = [];
let labels = [];

// Initialize webcam
navigator.mediaDevices.getUserMedia({ video: true })
  .then(stream => {
    webcam.srcObject = stream;
  })
  .catch(err => {
    console.error('Error accessing webcam:', err.message);
    alert('Could not access webcam. Please check your browser settings and permissions.');
  });

// Capture images
captureBtn.addEventListener('click', () => {
  const canvas = document.createElement('canvas');
  canvas.width = webcam.videoWidth;
  canvas.height = webcam.videoHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(webcam, 0, 0);

  const imgData = canvas.toDataURL('image/png');
  const img = document.createElement('img');
  img.src = imgData;
  imageContainer.appendChild(img);

  // Use tf.tidy to avoid memory leaks
  tf.tidy(() => {
    const tensor = tf.browser.fromPixels(canvas);
    dataset.push(tensor);
  });

  const label = prompt('Enter label for this image:');
  labels.push(parseInt(label, 10)); // Example: assuming numeric labels
});

// Train model
trainBtn.addEventListener('click', async () => {
  if (dataset.length === 0) {
    alert('No data collected!');
    return;
  }

  // Use tf.tidy to normalize and stack images
  const { xs, ys } = tf.tidy(() => {
    const inputs = dataset.map(img => img.div(255));
    const xsTensor = tf.stack(inputs);
    const ysTensor = tf.oneHot(tf.tensor1d(labels, 'int32'), 2); // Assuming 3 classes
    return { xs: xsTensor, ys: ysTensor };
  });

  // Define a model
  const model = tf.sequential();
  model.add(tf.layers.conv2d({
    inputShape: [webcam.videoHeight, webcam.videoWidth, 3],
    filters: 16,
    kernelSize: 3,
    activation: 'relu',
  }));
  model.add(tf.layers.flatten());
  model.add(tf.layers.dense({ units: 64, activation: 'relu' }));
  model.add(tf.layers.dense({ units: 3, activation: 'softmax' }));

  model.compile({
    optimizer: 'adam',
    loss: 'categoricalCrossentropy',
    metrics: ['accuracy'],
  });

  // Train the model
  await model.fit(xs, ys, {
    epochs: 10,
    callbacks: {
      onEpochEnd: (epoch, logs) => {
        console.log(`Epoch ${epoch}: Loss = ${logs.loss}`);
      },
    },
  });

  // Dispose of tensors after training
  xs.dispose();
  ys.dispose();
  model.dispose();

  alert('Training complete!');

  // Clear the dataset to free memory
  dataset.forEach(tensor => tensor.dispose());
  dataset = [];
  labels = [];
});