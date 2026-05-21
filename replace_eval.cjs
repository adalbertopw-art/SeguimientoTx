const fs = require('fs');
let content = fs.readFileSync('src/components/PatientDetail.tsx', 'utf8');

const startMarker = '<TabsContent value="evaluation">';
const endMarker = '</TabsContent>\n\n        <TabsContent value="history">';

const startIndex = content.indexOf(startMarker);
const endIndex = content.indexOf(endMarker);

if (startIndex !== -1 && endIndex !== -1) {
  const newContent = 
`<TabsContent value="evaluation">
          <PreTransplantStudy 
            patientId={patient.id} 
            initialData={profile?.preTransplant} 
            onSave={fetchData} 
          />
        </TabsContent>`;
  
  const finalContent = content.substring(0, startIndex) + newContent + '\n\n        <TabsContent value="history">' + content.substring(endIndex + endMarker.length);
  fs.writeFileSync('src/components/PatientDetail.tsx', finalContent);
  console.log('Replaced successfully');
} else {
  console.log('Markers not found');
}
